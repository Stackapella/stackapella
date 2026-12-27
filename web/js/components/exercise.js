// A course exercise (docs/vocal-coaching-plan.md, "A lesson", "The play-along screen"): the notes
// play (with a drone or chords underneath if it has them), then it's your turn; each note lights
// up in your colour while you're on it, never red, and counts notes
// in a row; then it's scored by the shared scorer, on pitch (an exercise's timing isn't judged).
// Trying, it's Wait for me (js/waitforme.js): each note plays and holds until you find it, then the
// next is placed on the audio clock. Everything that sounds is scheduled on the audio clock by the
// engine; the screen only reads the position and the mic.

import { addSung, flushSung } from '../voice-day.js';
import { audio, engine, hush, latencyNow, leadSeconds, unlock } from '../audio.js';
import { readyMic } from '../mic-check.js';
import { chartDots, holdPercent, longestHold } from '../results.js';
import { CAMERA, frameFor } from '../camera.js';
import { hzToMidi, midiName } from '../dsp.js';
import { formatNumber, t, tk } from '../i18n.js';
import { isSolfa, naming } from '../note-names.js';
import { loudnessStep, onLane, register } from '../livevoice.js';
import { pitchDisplay, stepDisplay } from '../pitch-display.js';
import { rangeFor, trackFrame, trackInWorker, WHISTLE_RANGE } from '../pitchtrack.js';
import { foldLive, foldTrack, sayFoldOnce } from '../whistle.js';
import { scoreTake, STRICTNESS } from '../scoring.js';
import { renderBacking, renderPart } from '../synth.js';
import { Gems, gemInk } from './gems.js';
import { Icon } from './icon.js';
import { showMicHelp } from '../mic-help.js';
import { LISTEN_CLARITY } from '../listen.js';
import { HeadphonesDialog } from './headphones.js';
import { KeyControl } from './key-control.js';
import { local, session as tabStorage } from '../storage.js';
import { courseRules } from '../game/effects.js';
import { BONUS_FROM, bonusRate } from '../game/combo.js';
import { heardFrame, HINT_AFTER, HOLD_TO_LIGHT, startWaiting } from '../waitforme.js';
import { counted, learning } from '../stores/learning.js';
import { heardTake, PLAY_SCORERS, rhythmOptions, withRhythm } from '../lesson-scores.js';
import { keepFirstTake } from './then-and-now.js';
import { GEM } from '../gem-spec.js';
import { ReadStave } from '../lesson-steps.js'; // loaded when a staff step needs it
import { styleBend } from '../style-scores.js';
import { underMix } from '../under-mix.js';
import { compareLines, openChoices, pitchAt, pulls, resolveChoices, speciesChecks } from '../harmony.js';
import { chordAt, ringReading } from '../tuning.js';
import { RING } from '../ring.js';
import { RingMeter } from './sing/ring-meter.js';
import { onTheBeat } from '../turns.js';

const TURN_SUNG = 'stackapella.turnSung'; // this device has sung a turn: the line that only they hear it has been said
// With turns on a phone, the room the lane leaves under it: the row under it, the one button with its words and the
// line under them, and the footer (the lane takes the rest, so they're never under the footer).
const TURN_BELOW = 375;
const BREATH = 1.2; // seconds from the tap to their turn, at least
const PHASE = { listen: tk('course.phase.listen'), turn: tk('course.phase.turn'), wait: tk('course.phase.wait') };
const HELD_BEATS = 24; // a note in Wait for me holds this long, at most (with headphones)
const WEAK_TAKE = 70; // a take under this percent (or unheard) is weak: after two, Sing it with the guide
const MIN_BEAT_PX = 48; // a beat is never narrower: a brick stays its note's length
const NAME_H = 23; // a pitch's name at the lane's start (css/painted.css .pa-air-name)
const LABELLED_BEAT_PX = 22; // a labelled lane's beat (the warm-up's pattern), scrolling past this
const LABELLED_SQUEEZE_PX = 16; // narrower still, only when the whole pass then fits
const LABEL_CHAR_PX = 9; // a syllable or name shows only when all of it fits its brick (never a cut-off "l…"), as Sing's lane
const LABEL_PAD_PX = 10;
const PLAYHEAD_AT = 0.35; // a longer exercise scrolls with the playhead here, across
const BRICK_GAP = 3; // between one brick and the next
const PARTNER_COLOR = 'var(--color-muted)'; // another voice's notes on the lane: faint, never yours
const MIX_PEAK = 0.95; // Hear it together never clips
const GIVEN_NOTE_LEVEL = 0.35; // Give me my note: quietly, under your voice
const GENEROUS_STARS = 2; // a first lesson's fair, finished go
const HEARD_FIRST_MOST = 89; // a take heard first (sight-singing): just under the top score (js/course.js starsFor's 90)
const DRONE_UNDER = 0.45; // the drone, under your take in Hear it together
const PARTNER_VOLUME = 0.5; // partner lines about 6 dB under the guide: listen more, never sing louder to hear yourself
let measuring = null; // a canvas to measure words with
/** `text`'s width in px in `font` (a CSS font). */
const textWidth = (text, font) => {
    measuring ??= document.createElement('canvas').getContext('2d');
    measuring.font = font;
    return measuring.measureText(text).width;
};
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * The exercise laid out in beats from 0, for a learner whose comfortable note is `base`: what plays
 * (`guide`, then `target` is what's sung and scored), and where it ends. `turn`: the notes play,
 * then a beat's gap, then the learner sings them back.
 */
export function layout(exercise, base) {
    const notes = styledNotes(exercise.notes.map((n) => laidNote(n, base)), exercise);
    const span = Math.max(...notes.map((n) => n.beat + n.length));
    if (exercise.turn === false) return withPartners({ guide: notes, target: sungNotes(notes), turnFrom: Math.min(...notes.map((n) => n.beat)), end: span + 0.5 }, exercise, base);
    const gap = 1;
    // Call and response (`answer`): what you sing back differs from the call.
    const sung = exercise.answer ? styledNotes(exercise.answer.map((n) => laidNote(n, base)), exercise) : sungNotes(notes);
    const sungSpan = exercise.answer ? Math.max(...sung.map((n) => n.beat + n.length)) : span;
    const target = sung.map((n) => ({ ...n, beat: n.beat + span + gap }));
    return withPartners({ guide: notes, target, turnFrom: span + gap, end: span + gap + sungSpan + 0.5 }, exercise, base);
}

/**
 * A note laid out for the learner: in beats, its pitch `step` semitones from `base`. A per-note
 * `cents` tunes it off the piano's (a pure third sits at -14); `listenOnly` is heard, never sung;
 * `choices` are steps any of which is right.
 */
function laidNote(n, base) {
    const note = { beat: n.beat, length: n.length, pitch: base + n.step + (n.cents ?? 0) / 100, lyric: n.lyric ?? null, vibrato: n.vibrato ?? null };
    if (n.listenOnly) note.listenOnly = true;
    if (n.choices) note.choices = n.choices.map((step) => base + step);
    if (n.bend) note.bend = n.bend;
    if (n.voice) note.voice = n.voice;
    if (n.style) note.style = n.style;
    return note;
}

/**
 * A note's `style` (a scoop, a fall-off, a slide into the next note, a cry: the Pop and country
 * course) sung by the guide: its bend from styleBend (js/style-scores.js), the same numbers that
 * star it. A note's own `bend` wins.
 */
function styledNotes(notes, exercise) {
    return notes.map((n, i) => (n.style && !n.bend ? { ...n, bend: styleBend(n, notes[i + 1], exercise, notes[i - 1] ?? null) ?? undefined } : n));
}

/** A take that began `frames` into a run, in its place in it: silence before. Pure. */
export function placedAt(samples, frames) {
    const whole = new Float32Array(frames + samples.length);
    whole.set(samples, frames);
    return whole;
}

/**
 * A drone that fades away (Folk's "On your own"): its rendered samples brought down to silence from
 * `fromSeconds` over `overSeconds`, in the buffer itself, so the fade rides the audio clock with
 * the rest of the take.
 */
export function fadeOut(samples, sampleRate, fromSeconds, overSeconds) {
    const start = Math.max(0, Math.round(fromSeconds * sampleRate));
    const length = Math.max(1, Math.round(overSeconds * sampleRate));
    for (let i = start; i < samples.length; i++) samples[i] *= Math.max(0, 1 - (i - start) / length);
    return samples;
}

/** Give me my note: the note being sung now, or the next one (`target` in beats), or null when the line is over. */
export function noteToGive(target, beatNow) {
    return target.find((n) => n.beat + n.length > beatNow) ?? null;
}

/** A ring reading against another pure target (`pure`, cents from the piano's pitch): judged again as ringReading does. */
export function judged(reading) {
    const off = reading.cents - reading.pure;
    const state = reading.state === 'waved' ? 'waved' : Math.abs(off) <= RING.locked ? 'ringing' : Math.abs(off) <= RING.close ? 'close' : 'off';
    return { ...reading, off, state };
}

/** The notes the learner sings: all but the listen-only ones. */
function sungNotes(notes) {
    return notes.some((n) => n.listenOnly) ? notes.filter((n) => !n.listenOnly) : notes;
}

// Through a speaker, a partner's call in a scored turn sounds only in your rests, clear of your notes by these margins:
// before your next note, the entry look-back (scoring.js ENTRY_WINDOW, 0.25 s), the synth's release and the room's tail;
// after your last, a singer a little late.
export const CALL_CLEAR_BEFORE = 0.4;
export const CALL_CLEAR_AFTER = 0.15;

/**
 * Through a speaker, what of a partner line sounds (`notes`, laid, in beats): all of it before `until` (the scored
 * turn), cut there; after it, each run of joined notes (a call) that lies wholly in one of your rests, clear of the
 * `target` notes you sing by CALL_CLEAR_BEFORE and CALL_CLEAR_AFTER, kept whole, never cut (the courses lead's
 * Sea shanties review: the crew's calls between your answers fell silent). `calls`: the kept calls' spans, in beats.
 */
export function speakerPartnerNotes(notes, target, until, beatSeconds) {
    const before = notes.filter((n) => n.beat < until).map((n) => ({ ...n, length: Math.min(n.length, until - n.beat) }));
    const runs = [];
    for (const n of [...notes].filter((x) => x.beat >= until).sort((a, b) => a.beat - b.beat)) {
        const run = runs.at(-1);
        if (run && Math.abs(run.at(-1).beat + run.at(-1).length - n.beat) < 1e-6) run.push(n);
        else runs.push([n]);
    }
    const kept = runs.filter((run) => {
        const from = run[0].beat * beatSeconds;
        const to = (run.at(-1).beat + run.at(-1).length) * beatSeconds;
        return target.every((t) => to <= t.beat * beatSeconds - CALL_CLEAR_BEFORE || from >= (t.beat + t.length) * beatSeconds + CALL_CLEAR_AFTER);
    });
    return { notes: [...before, ...kept.flat()], calls: kept.map((run) => [run[0].beat, run.at(-1).beat + run.at(-1).length]) };
}

/** A take's pitch track with the kept calls' spans (beats, from speakerPartnerNotes) silenced, and a tail after each: the mic heard them, not you. */
export function withoutCalls(track, calls, beatSeconds, tail = CALL_CLEAR_AFTER) {
    if (!calls.length) return track;
    const hz = Float32Array.from(track.hz);
    for (const [from, to] of calls) for (let k = Math.max(0, Math.floor(from * beatSeconds * track.rate)); k < Math.min(hz.length, Math.ceil((to * beatSeconds + tail) * track.rate)); k++) hz[k] = 0;
    return { ...track, hz };
}

/**
 * Partner lines (`with`, the Counterpoint course): other voices that sound while you sing, never
 * scored. Each is `{ notes, volume? }` in steps and beats on the exercise's own timeline, or
 * `{ delay, steps? }`: the sung line itself, `delay` beats later and `steps` higher (a round, a
 * canon). The exercise ends when the last voice does.
 */
function withPartners(laid, exercise, base) {
    if (!exercise.with?.length) return laid;
    const partners = exercise.with.map((line) => ({
        volume: line.volume ?? PARTNER_VOLUME,
        notes: line.notes ? line.notes.map((n) => laidNote(n, base)) : laid.target.map(({ choices, ...n }) => ({ ...n, beat: n.beat + line.delay, pitch: n.pitch + (line.steps ?? 0) })),
    }));
    const last = Math.max(...partners.flatMap((p) => p.notes.map((n) => n.beat + n.length)));
    return { ...laid, partners, end: Math.max(laid.end, last + 0.5) };
}

/**
 * What the guide sings in a run: the notes to listen to (for a turn, the call; over a drone or with
 * partners, nothing while you sing), and always any listen-only note. With `guide: false` (a cold
 * start: sing before you hear it), only those.
 */
export function heardNotes(laid, exercise, mode) {
    const listenOnly = laid.guide.filter((n) => n.listenOnly);
    if (exercise.guide === false || (mode === 'play' && exercise.turn === false)) return listenOnly;
    return laid.guide;
}

/**
 * Where the drone sounds, in beats, up to `under`: from the start, or with `guide: false`, before
 * the turn only, or from `droneAfter` beats into it (revealing how close you were).
 */
export function droneSpan(laid, exercise, under, leadBeats = 0) {
    if (exercise.guide !== false) return { from: 0, to: under };
    // A line with no guide whose drone starts with it (`droneAfter: 0` on a line that's all yours): do sounds
    // through the lead before beat 0 too (`leadBeats`: the look and any count-in), so a reader hears the key
    // while reading the stave, then sings over the same unbroken drone (the courses lead's teacher reviewer).
    if (exercise.droneAfter === 0 && laid.turnFrom === 0) return { from: -leadBeats, to: under };
    if (exercise.droneAfter != null) return { from: laid.turnFrom + exercise.droneAfter, to: under };
    return { from: 0, to: Math.min(under, laid.turnFrom) };
}

/** A trail's points as an SVG path: `place` a point to [x, y], or null to leave it out; a point with no pitch lifts the pen. */
export function trailPath(points, place) {
    let d = '';
    let down = false;
    for (const point of points) {
        const at = point.midi === null ? null : place(point);
        if (at) d += `${down ? 'L' : 'M'}${at[0].toFixed(1)} ${at[1].toFixed(1)}`;
        down = !!at;
    }
    return d;
}

/** Whether a sung pitch (MIDI) is on `target` within `cents`, in any octave (a man singing an alto line). */
export function onNote(midi, target, cents) {
    const off = ((((midi - target) % 12) + 18) % 12) - 6; // the nearest octave, in semitones
    return Math.abs(off * 100) <= cents;
}

const HEADPHONES_ASKED = 'stackapella.headphonesAsked'; // the lesson that needs headphones last asked about this visit

/** Headphones on (this visit, or "don't remind me"), the speaker chosen, or not asked yet (null). */
function listening() {
    if (tabStorage.get('stackapella.headphones') === '1' || local.get('stackapella.headphones.never') === '1') return 'headphones';
    return tabStorage.get('stackapella.speaker') === '1' ? 'speaker' : null;
}

/**
 * A play step's score from a take's pitch track (`laid`: layout()'s output): the default measure (scoreTake), a
 * course's own (PLAY_SCORERS, by the step's `score`), a held note's ('hold') or the beat's (`rhythm`), and a generous
 * first lesson's floor. A step that only listens for a voice ('heard') has no percent: `sounded` says whether it was heard
 * (null on every other step). Pure, so the scoring guard (tests/score-guard.test.js) walks every course's steps through the
 * same path a singer's take takes.
 */
export function scorePlayTake({ track: heard, laid, exercise, beatSeconds, strictness, personal = {}, speaker = false, latencyMeasured = true }) {
    // A whistle (`whistle`, js/whistle.js) is moved down onto the written line by whole octaves first, so every measure
    // reads it as sung there; a course's own measure gets the take as heard too (`heard`: the whistle note's finder).
    const { track, octaves: whistled } = exercise.whistle ? foldTrack(heard, laid.target.map((n) => ({ start: n.beat * beatSeconds, end: (n.beat + n.length) * beatSeconds, pitch: n.pitch }))) : { track: heard, octaves: 0 };
    // A note with `choices` is judged as the one you sang (js/harmony.js), then scored as any note.
    const notes = laid.target.some((n) => n.choices) ? resolveChoices(track, laid.target, beatSeconds) : laid.target;
    // `rhythm` (true or "swing", default-scored steps only): the timing is measured too, and counts 30%.
    const rhythm = exercise.rhythm && !exercise.score ? exercise.rhythm : null;
    const score = scoreTake(track, notes, { beatSeconds, startSeconds: 0, strictness, timing: rhythm ? (latencyMeasured ? 'measured' : 'estimated') : 'none', ...rhythmOptions(rhythm, beatSeconds), crossing: true }); // a quick joined note read from where you crossed onto it
    const timed = withRhythm(score, { rhythm, speaker, measured: latencyMeasured });
    const cents = STRICTNESS[strictness] ?? STRICTNESS.relaxed;
    const target = notes.map((n) => ({ start: n.beat * beatSeconds, end: (n.beat + n.length) * beatSeconds, pitch: n.pitch }));
    const dots = chartDots(track, target, { cents }).filter((d) => d.t >= target[0].start - 0.5 && d.t <= target.at(-1).end + 0.5);
    // A held note (score: 'hold'): stars for how long and how steadily, not just its middle.
    // A course's own measure (js/lesson-scores.js) has the first say when the step names one.
    const sounded = exercise.score === 'heard' ? heardTake(track, target) : null;
    const scorer = PLAY_SCORERS[exercise.score];
    const own = scorer && score.status === 'scored' ? scorer({ track, heard, dots, target, notes, beatSeconds, strictness, exercise, personal, speaker, timing: latencyMeasured ? 'measured' : 'estimated' }) : null;
    const percent = score.status !== 'scored' || sounded !== null ? null : own ? own.percent : exercise.score === 'hold' ? holdPercent(dots, target) : timed ? timed.percent : score.percent;
    // A first lesson's kinder stars (`generous`) on the default measure: a fair, finished go earns at least two stars,
    // while the percent stays as measured (the serious skin says it plainly). A registered scorer reads `generous` its
    // own way. A generous first lesson's floor holds whoever scores it: the default, or a course's own measure.
    const minStars = exercise.generous && percent !== null ? Math.max(GENEROUS_STARS, own?.minStars ?? 0) : own?.minStars ?? null;
    return { notes, score, timed, target, cents, dots, own, percent, minStars, whistled, sounded };
}

export const Exercise = {
    components: { Gems, Icon, HeadphonesDialog, KeyControl, ReadStave, RingMeter },
    props: {
        exercise: { type: Object, required: true },
        base: { type: Number, required: true }, // the learner's comfortable note (MIDI)
        mode: { type: String, default: 'play' }, // listen (only hear it), try (the guide sings along), play (scored)
        strictness: { type: String, default: 'relaxed' },
        color: { type: String, default: 'var(--color-part-4)' },
        // The key (128.png): shown with Lower and Higher above the play button, when the lesson gives one.
        musicKey: { type: String, default: null },
        canLower: { type: Boolean, default: true },
        canHigher: { type: Boolean, default: true },
        higherShown: { type: Boolean, default: true }, // Higher at all (a lower-only lesson: `keyRange.up: 0`)
        // The workout (85.png) draws its own Start, Hear it first and starting note, and calls start()
        // and stop(): without the round play button and the key here.
        bare: { type: Boolean, default: false },
        // Every lane (Hillel's warm-up design, then the lessons too): each row named down the side with a
        // line through it, no drifting specks, room top and bottom so no brick is cut off, and a turn
        // drawn once with the playhead crossing it twice. Off only to see the old lane.
        labelled: { type: Boolean, default: true },
        // Beats of rest the exercise starts with (the warm-up's get-ready and Breathe between rounds),
        // and what the status line says through them: on the audio clock, like the notes.
        restBeats: { type: Number, default: 0 },
        restLabel: { type: String, default: '' },
        // The host says the status itself, beside its own button (`status`): never said twice.
        statusBeside: { type: Boolean, default: false },
        // A Plus course's lesson (views/learn.js): an earlier step's take to sing over (`exercise.under`),
        // and the course's own values for a registered scorer (js/lesson-scores.js).
        // Earlier takes of this visit beneath this one (`exercise.under`, js/under-mix.js underLayers): each
        // `{ samples, sampleRate, loopBeats, volume }`, looped or once, quieter in the order listed.
        underTakes: { type: Array, default: () => [] },
        // A lesson that needs headphones (`headphones: "needed"`, its own or its course's): its id, so the ask comes
        // again there, once a lesson, even when the speaker was picked earlier in this visit.
        headphonesFor: { type: String, default: '' },
        personal: { type: Object, default: () => ({}) },
        // A lesson's own scored step (views/learn.js): its runs of 10 or more earn the combo bonus; the
        // workout's rounds and anything else don't (game mode's pop-ups never promise it there).
        earnsBonus: { type: Boolean, default: false },
        // Listen, then your turn (js/turns.js, Hillel's 8a): whose turn it is, a tap before they sing, numbered notes that tick.
        turns: { type: Boolean, default: false },
        noMore: { type: Boolean, default: false }, // with turns: the step's takes are used up (no Sing again)
    },
    // done: { percent, word, tips, sung } after a run (sung: the target notes lit, for the range);
    // practised: the seconds of a run with the mic, for the weekly goal.
    emits: ['done', 'practised', 'lower', 'higher', 'lit', 'stage', 'status'], // stage: with turns, whose turn it is now
    // stage, with turns: 'idle' (nothing heard yet), 'listen', 'ready' (heard), 'sing' or 'done'; matched: the notes the score says were.
    data: () => ({ laneTop: 0, stage: 'idle', matched: null, ticked: new Set(), unheard: false, firstGo: local.get(TURN_SUNG) !== '1', width: 0, running: false, starting: false, scoring: false, position: 0, live: null, bead: null, lit: new Set(), hitAt: {}, waitFoundAll: false, error: null, asking: false, speaker: listening() === 'speaker', waiting: null, combo: 0, bonus: 0, chosen: {}, revealed: false, weakTakes: 0, withGuide: false, lead: 0, heardFirst: false, hearing: false, ring: null }),
    template: `
        <div :class="turns ? 'flex flex-col gap-3.5 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1fr)_340px] min-[900px]:grid-rows-[1fr_1.4fr_auto] min-[900px]:gap-x-12' : 'space-y-4'" :data-turns="turns ? turnStage : null">
            <!-- With turns, from a wide screen: the lane takes the width, whose turn it is and the button beside it (Hillel: "extrapolate for desktop"). -->
            <!-- Whose turn it is (Hillel's 8a): each half starts it too, so the notes can be heard again at any time. -->
            <div v-if="turns" class="grid grid-cols-2 gap-1 rounded-full bg-panel p-1 min-[900px]:col-start-2 min-[900px]:row-start-1 min-[900px]:mb-4 min-[900px]:self-end" role="group" :aria-label="t('course.turns.label')" data-turn-tabs>
                <button type="button" class="tap-44 flex min-h-8 items-center justify-center rounded-full px-2 py-1 text-center text-sm font-bold leading-tight transition-colors" :class="listening ? 'bg-cream text-ink' : 'text-subtle hover:text-cream'" :aria-pressed="listening ? 'true' : 'false'" :disabled="scoring" data-turn="listen" @click="hearTurn">{{ t('course.turns.listen') }}</button>
                <button type="button" class="tap-44 flex min-h-8 items-center justify-center rounded-full px-2 py-1 text-center text-sm font-bold leading-tight transition-colors" :class="listening ? 'text-subtle hover:text-cream' : 'bg-record text-record-label'" :aria-pressed="listening ? 'false' : 'true'" :disabled="scoring || noMore || (onBeat && !running)" data-turn="sing" @click="singTurn">{{ t('course.turns.sing') }}</button>
            </div>
            <!-- The lane (Hillel's arcade pass, ux-spec 5.7c): the exercise framed tight and centred, its
                 notes as glass gems on a stage; the next breathes, the note now glows with a rim, a hit
                 pops and sparkles and keeps a tick, a miss dims. Notes only to listen to are dashed. -->
            <!-- Wait for me (Hillel's 80.png): one note at a time. Its pills across the top (found, now,
                 coming); the note as a long glass gem that fills only while you're on it; your voice as a
                 bead with a dashed guide to it; the waiting chip and Slide up or Come down when
                 you're off; a big line under it; Hear the note and Start over. -->
            <template v-if="mode === 'try'">
                <ol v-if="laid.guide.length > 1" class="flex flex-wrap gap-2" :aria-label="t('course.wait.notes')" data-wait-pills>
                    <li v-for="(n, i) in laid.guide" :key="i" class="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold" :class="pillDone(i) ? 'border-transparent' : i === waitIndex && running ? 'border-accent text-cream' : 'border-edge text-muted'" :style="pillDone(i) ? { background: color, color: paintText(color) } : null" translate="no">
                        <Icon v-if="pillDone(i)" name="check" :size="12" />{{ name(n.pitch) }}
                    </li>
                </ol>
                <!-- The note to find is a ring in the sky, and your voice a red line that ends in a dot: level with it, you're on it, and the ring fills
                     with gold (Hillel's learning screens, 2026-12-24). The dot stays on the ring's left, so it never covers the note. -->
                <div class="pa-air-sheet"><div class="lane-stage pa-air relative overflow-hidden" :style="{ height: waitHeight + 'px' }" role="img" :aria-label="waitLabel" data-wait-lane>
                    <template v-if="waitNote && !waitDone">
                        <svg v-if="heardWait" class="pointer-events-none absolute inset-0 size-full" aria-hidden="true"><path v-if="trailWait" class="pa-trail" :d="trailWait" /><line class="pa-air-guide" :x1="beadX + '%'" x2="32%" :y1="waitY(liveWait)" :y2="waitY(waitNote.pitch)" /></svg>
                        <div class="pa-ring-long" :data-on="onNote ? '' : null" :style="{ top: waitY(waitNote.pitch) + 'px', '--fill': fill }"><span translate="no">{{ name(waitNote.pitch) }}</span></div>
                        <i v-if="heardWait" class="pa-voice" :style="{ left: beadX + '%', top: waitY(liveWait) + 'px', opacity: bead.style.opacity }" aria-hidden="true" data-voice-dot></i>
                        <p v-if="running && !onNote" data-ui="facts" class="absolute start-3 top-3 flex items-center gap-2 rounded-full bg-raised px-3 py-1 text-xs font-bold text-cream" role="status">
                            {{ t('course.wait.waiting') }}<span v-if="waiting?.direction" class="text-accent-strong">· {{ waiting.direction === 'higher' ? t('course.wait.slideUp') : t('course.wait.comeDown') }}</span>
                        </p>
                    </template>
                    <div v-else-if="waitDone" class="absolute inset-0 grid place-items-center text-center" role="status" data-wait-done>
                        <div class="pa-air-said"><p class="text-2xl font-bold text-cream">{{ t('course.wait.allMatched', { count: laid.guide.length }) }}</p><p class="mt-1 text-sm text-muted">{{ t('course.wait.next', { count: laid.guide.length }) }}</p></div>
                    </div>
                </div></div>
                <!-- Matched, the stage above says so: the result said once (design rules). -->
                <div v-if="!waitDone" class="pa-air-row">
                    <div class="min-w-0" aria-live="polite">
                        <p class="pa-air-title">{{ waitHeadline }}</p>
                        <p class="text-base text-muted">{{ waitLine }}</p>
                    </div>
                    <button v-if="!bare && !running" type="button" class="group pa-go" :disabled="scoring" @click="start()"><span data-play-disc><Icon :name="startIcon" :size="26" /></span><span>{{ startLabel }}</span></button>
                </div>
                <KeyControl v-if="musicKey && !running && !scoring && !waitDone" class="pa-row" :music-key="musicKey" :can-lower="canLower" :can-higher="canHigher" :higher-shown="higherShown" @lower="$emit('lower')" @higher="$emit('higher')" />
            </template>
            <!-- Sight-singing (docs/sight-singing-plan.md): a step with \`staff\` is read from a stave, not the lane -->
            <ReadStave v-else-if="staffStep" :notes="laid.target" :home="base" :tempo="exercise.tempo ?? 72" :time="exercise.staff.time ?? '4/4'" :pickup="exercise.staff.pickup ?? 0" :music-key="exercise.song || exercise.staff.pickup !== undefined ? musicKey : null" :names="exercise.staff.names ?? 'on'" :lit="staffLit" :look="running && lookLeft > 0 ? lookLeft : null" :counting="running && lookLeft <= 0 && lead > 0 ? countBeat : null" :color="color" />
            <div v-else class="pa-air-sheet" :class="turns ? 'min-[900px]:col-start-1 min-[900px]:row-span-2 min-[900px]:row-start-1' : ''"><div class="lane-stage pa-air relative overflow-hidden" :style="{ height: height + 'px' }" role="img" :aria-label="label">
                <template v-if="labelled">
                    <template v-for="p in pitchesUsed" :key="'l' + p">
                        <span class="pa-air-line" :style="{ top: y(p) + 'px' }" aria-hidden="true"></span>
                        <span class="pa-air-name" :style="nameStyle.get(p)" :data-close="nameStyle.get(p)['--h'] ? '' : null" aria-hidden="true" translate="no">{{ name(p) }}</span>
                    </template>
                </template>
                <span v-for="p in labelled ? [] : rows" :key="'r' + p" class="absolute inset-x-0 h-px" :class="p % 12 === 0 ? 'bg-cream/10' : 'bg-cream/[0.04]'" :style="{ top: y(p - 0.5) + 'px' }" aria-hidden="true"></span>
                <!-- A few notes on a sound are rings on one dotted path, a held one a long ring; a line with words, or with another voice, is bars. -->
                <svg v-if="ringed" class="pointer-events-none absolute inset-0 size-full" aria-hidden="true"><path class="pa-way" :d="ringWay" /></svg>
                <Gems v-else :bricks="laneBricks" />
                <template v-if="numbered"><div v-for="(n, i) in shown" :key="'n' + i" class="absolute flex items-center justify-end gap-[5px] whitespace-nowrap pe-[8px] text-[14px] font-extrabold tabular-nums min-[900px]:text-[16px]" :style="bar(n, i)" :data-lane-note="'sung'" :data-matched="litNow(i) ? '' : null"><Icon v-if="litNow(i)" name="check" :size="16" class="shrink-0" /><span translate="no">{{ litNow(i) ? formatNumber(i + 1) : numberWord(n, i) }}</span></div></template>
                <template v-for="(n, i) in numbered ? [] : shown" :key="i"><div v-if="ringed" class="pa-note-ring" :style="ringStyle(n, i)" :data-lane-note="brickState(n, i).ghost ? 'guide' : 'sung'" :data-now="brickState(n, i).rim ? '' : null" :data-lit="litNow(i) ? '' : null" :data-missed="brickState(n, i).settle ? '' : null"><span v-if="labelFits(n)" translate="no">{{ noteWord(n) }}</span></div><div v-else-if="drawn(n, i) === 'full'" class="absolute flex items-center gap-1 font-bold" :class="turns ? 'justify-end whitespace-nowrap pe-2.5 text-[14px] min-[900px]:text-[16px]' : wide(n) ? 'px-3 text-sm' : labelled ? 'justify-center px-0 text-xs' : 'justify-center px-1 text-sm'" :style="bar(n, i)" :data-lane-note="brickState(n, i).ghost ? 'guide' : 'sung'" :data-matched="turns && litNow(i) ? '' : null">
                    <span v-if="labelFits(n)" class="truncate" translate="no">{{ noteWord(n) }}</span>
                    <Icon v-if="litNow(i) && wide(n)" name="check" :size="14" class="ms-auto shrink-0" />
                    <!-- With turns, a short note keeps its word and has its tick at the corner: never colour alone. -->
                    <span v-else-if="turns && litNow(i)" class="absolute -end-1.5 -top-2 grid size-[18px] place-items-center rounded-full bg-cream text-ink"><Icon name="check" :size="12" /></span>
                </div></template>
                <!-- A word too long for its note sits just above it, at the note's start, so every sung word is read at a phone's
                     width (the first song's walk, 2026-12-09); never a note's name, and never over the word before it. -->
                <span v-for="w in wordsAbove" :key="'w' + w.key" class="pointer-events-none absolute whitespace-nowrap rounded px-0.5 text-xs font-semibold leading-4 text-cream" :style="{ left: w.x + 'px', top: w.y + 'px', font: w.font }" aria-hidden="true" translate="no" data-word-above>{{ w.text }}</span>
                <!-- More of the exercise to the right (it scrolls into view as it plays): the edge fades, so nothing looks cut off. -->
                <span v-if="moreRight" class="pa-air-more pointer-events-none absolute inset-y-0 end-0 w-16" aria-hidden="true" data-lane-more></span>
                <div v-if="running" class="lane-beam absolute inset-y-0 w-[3px] -translate-x-1/2" :style="{ left: x(beatNow) + 'px', '--beam': turns || phaseKey === 'listen' ? 'var(--color-cream)' : color }"></div>
                <!-- Your voice: one red line, ending in a dot on the playhead at the pitch you sing. -->
                <template v-if="running && !coldTurn">
                    <svg v-if="trailRun" class="pointer-events-none absolute inset-0 size-full" aria-hidden="true"><path class="pa-trail" :d="trailRun" /></svg>
                    <i v-if="bead" class="pa-voice" :style="{ left: x(beatNow) + 'px', top: y(liveShown) + 'px', opacity: bead.style.opacity }" aria-hidden="true" data-voice-dot></i>
                </template>
            </div></div>
            <!-- Tune the chord (exercise.tuning, ux-spec 5.10c): a held chord note against its pure tuning, a view only, never scored; hidden through a speaker -->
            <RingMeter v-if="running && ring" class="mx-auto w-full max-w-md" :reading="ring" :color="color" data-lesson-ring />
            <!-- Bare (the host has its own Start): at rest the empty line takes no room, so no gap sits under the lane (the finish-line audit); it stays a live region. -->
            <p v-if="mode !== 'try' && !statusBeside" class="text-center text-sm font-semibold" :style="{ color: phaseKey === 'listen' ? null : color }" :class="[phaseKey === 'listen' ? 'text-muted' : '', turns || (bare && !running && !scoring) ? 'sr-only' : 'min-h-6']" aria-live="polite" data-lane-status>{{ statusWords }}</p>
            <!-- Under the lane, one row: the key, or that it starts from a typical note (views/learn.js). -->
            <div v-if="turns" class="min-[900px]:col-start-1 min-[900px]:row-start-3" :class="running || scoring ? 'invisible' : ''" data-turn-row><KeyControl v-if="musicKey" class="w-full" :music-key="musicKey" :can-lower="canLower" :can-higher="canHigher" :higher-shown="higherShown" @lower="$emit('lower')" @higher="$emit('higher')" /><slot name="under" /></div>
            <div v-if="running && waiting" class="flex flex-wrap justify-center gap-3">
                <button v-if="waiting.searching > 2 * HINT_AFTER" type="button" class="btn-ghost btn-sm" @click="skipNote">{{ t('course.skipNote') }}</button>
            </div>
            <p v-if="error" class="text-center text-sm text-bad" role="alert">{{ error }}</p>
            <p v-if="speaker && soundsUnder && ((mode !== 'try' && exercise.score !== 'heard') || answered())" class="text-center text-sm text-muted">{{ mode === 'try' ? t('course.speakerTry') : exercise.turn === false ? (laid.turnFrom > 0 ? t('course.speakerUnder') : t('course.speakerUnderAtOnce')) : t('course.speakerPlay') }}</p>
            <HeadphonesDialog v-if="asking" speaker-option simple :needed="!!headphonesFor" :action="t('headphones.on')" @ok="headphonesOn" @speaker="useSpeaker" @close="asking = false" />
            <!-- Waiting for you needs no Stop: Hear the note again, or Start over. -->
            <div v-if="mode === 'try' && (running || waitDone)" class="flex flex-wrap justify-center gap-3">
                <button v-if="waitNote && !waitDone" type="button" class="btn-secondary" data-wait-hear @click="playNote(waitIndex)"><Icon name="play" :size="16" /> {{ t('course.wait.hear', { note: name(waitNote.pitch) }) }}</button>
                <button type="button" :class="waitDone ? 'link-quiet min-h-11 text-sm' : 'btn-secondary'" @click="startOver">{{ t('course.wait.startOver') }}</button>
            </div>
            <!-- 128.png: the key with Lower and Higher, then the one button, which says what it does. What's left to do is said beside the way on (views/learn.js). -->
            <div v-else-if="!bare && mode !== 'try'" class="flex flex-col items-center gap-5" :class="turns ? 'pt-1 min-[900px]:col-start-2 min-[900px]:row-span-2 min-[900px]:row-start-2 min-[900px]:pt-2' : ''">
                <KeyControl v-if="musicKey && !running && !scoring && !turns" class="pa-row w-full" :music-key="musicKey" :can-lower="canLower" :can-higher="canHigher" :higher-shown="higherShown" @lower="$emit('lower')" @higher="$emit('higher')" />
                <!-- One button, which always says what it does (8a). -->
                <button v-if="turns" type="button" class="group flex max-w-full flex-col items-center gap-2.5 disabled:opacity-50" :disabled="scoring || (noMore && stage === 'done')" data-turn-go @click="go">
                    <span class="grid size-20 place-items-center transition group-hover:scale-105 bubble bubble-lg bubble-ringed [@media(max-height:45rem)]:size-16 min-[900px]:size-24" :class="listening ? 'bubble-primary' : 'bubble-record'" data-play-disc aria-hidden="true"><span v-if="scoring" class="spinner size-6"></span><Icon v-else :name="goIcon" :size="30" /></span>
                    <span class="text-center text-base font-bold text-cream [text-wrap:balance]" data-turn-words><template v-if="said">{{ said }}<span data-turn-dot> · </span></template><span class="whitespace-nowrap" data-turn-does>{{ goWords }}</span></span>
                </button>
                <p v-if="turns && stage === 'ready' && firstGo && !onBeat" class="-mt-3 text-center text-sm text-muted" data-turn-private>{{ t('course.turns.onlyYou') }}</p>
                <p v-if="turns && stage === 'done' && unheard && !running" class="-mt-2 max-w-xs text-center text-sm text-muted [text-wrap:balance]" role="status" data-turn-unheard>{{ t('course.turns.closer') }}</p>
                <button v-if="turns && stage === 'done' && !running && !scoring && !noMore && !unheard && (matched?.size ?? 0) < laid.target.length" type="button" class="link -mt-3 inline-flex min-h-11 items-center text-[15px]" data-turn-hear @click="hearTurn">{{ t('course.turns.hearAgain', { count: laid.target.length }) }}</button>
                <button v-if="!turns" type="button" class="group pa-go" :disabled="scoring" @click="running ? stop() : start()">
                    <span data-play-disc><Icon :name="running ? 'stop' : startIcon" :size="26" /></span>
                    <span>{{ running ? t('studio.stop') : startLabel }}</span>
                </button>
                <!-- After two weak takes, a take with the guide singing too, unscored (the pitch course's review). -->
                <button v-if="mode === 'play' && weakTakes >= 2 && !running && !scoring" type="button" class="btn-ghost btn-sm" data-sing-with-guide @click="singWithGuide">{{ t('course.withGuide') }}</button>
                <!-- Hear it first (sight-singing): the line played as written before you read it; the take then can't take the top score. -->
                <button v-if="mode === 'play' && exercise.hearFirst && !running && !scoring" type="button" class="btn-ghost btn-sm" :disabled="hearing" data-hear-first @click="hearItFirst">{{ hearing ? t('course.read.hearing') : t('course.read.hearFirst') }}</button>
                <p v-if="mode === 'play' && exercise.hearFirst && heardFirst && !running" class="text-sm text-muted" role="status">{{ t('course.read.heardFirst') }}</p>
                <button v-if="mode === 'play' && exercise.giveNote && running && phaseKey === 'turn' && !speaker" type="button" class="btn-ghost btn-sm" data-give-note @click="giveNote">{{ t('course.giveNote') }}</button>
                <p v-if="withGuide && running" class="text-sm text-muted" role="status">{{ t('course.withGuideNote') }}</p>
            </div>
        </div>`,
    setup: () => ({ formatNumber, PHASE, HINT_AFTER, gemInk }),
    computed: {
        /** What the live reading listens for: a whistle's range (pitchtrack.js WHISTLE_RANGE), else a voice's, at the lane's bar. */
        liveRange: (vm) => ({ ...(vm.exercise.whistle ? WHISTLE_RANGE : {}), minClarity: LISTEN_CLARITY }),
        /** What's happening now, in a word or two: a rest's own words, Listen, Your turn, Listening back. */
        statusWords() {
            if (this.running) return this.restLabel && this.beatNow < this.restBeats ? this.restLabel : t(PHASE[this.phaseKey]);
            if (this.scoring) return t('course.scoring');
            if (!this.turns) return '';
            return this.stage === 'ready' ? t('course.turns.ready') : this.stage === 'done' ? this.said : '';
        },
        /** The lane's notes as bricks (js/glass.js), one canvas for all of them. */
        laneBricks() {
            const bricks = this.shown.flatMap((n, i) => {
                const drawn = this.drawn(n, i);
                if (drawn === 'hidden') return [];
                const own = n.choices ? this.choiceBricks(n, i) : [{ ...this.place(n), color: this.turns ? this.turnColor(n, i) : this.color, ...this.brickState(n, i) }];
                return drawn === 'faint' ? own.map((b) => ({ ...b, ghost: true, glow: 0 })) : own;
            });
            return this.partnerBricks.length ? [...this.partnerBricks, ...bricks] : bricks;
        },
        /**
         * Partner lines (`with`): another voice's notes, faint and flat, drawn in your line's octave
         * (as your own voice is folded), so a voice an octave away never shrinks your notes.
         */
        partnerBricks() {
            return this.partnerNotes.map((n) => ({ ...this.place(n), color: PARTNER_COLOR, ghost: true }));
        },
        // ---- Listen, then your turn (`turns`) ----
        onBeat: (vm) => onTheBeat(vm.exercise),
        /** Where it is: as it stands, or, where your turn comes by itself on the beat, as the clock says. */
        turnStage: (vm) => (vm.running && vm.onBeat ? (vm.phaseKey === 'listen' ? 'listen' : 'sing') : vm.stage),
        listening: (vm) => vm.turnStage === 'idle' || vm.turnStage === 'listen',
        goIcon: (vm) => (vm.running ? 'stop' : vm.stage === 'idle' ? 'play' : 'record'),
        /** What the button does, or what's happening. */
        goWords() {
            if (this.scoring) return t('course.scoring');
            const stage = this.turnStage;
            if (stage === 'listen') return t('course.turns.playing'); // the notes sound; a word about listening read as if the mic were on (Hillel, 2026-12-09)
            if (stage === 'sing') return this.breathing ? t('course.turns.breathe') : t('course.turns.singing');
            if (stage === 'ready') return this.onBeat ? t('course.turns.playAnd') : t('course.turns.tap');
            if (stage === 'done') return this.noMore ? '' : t('course.turns.again');
            return this.onBeat ? t('course.turns.playAnd') : t('course.turns.play', { count: this.laid.target.length });
        },
        /** Before what the button does, once they've sung: how it went. */
        said: (vm) => (vm.turnStage !== 'done' || vm.scoring ? '' : vm.unheard ? t('course.turns.unheard') : vm.matchedWords),
        /** Their turn tapped, and not begun: a breath first. */
        breathing: (vm) => vm.turnStage === 'sing' && !vm.onBeat && vm.running && vm.position <= vm.laid.turnFrom * vm.beatSeconds + 1e-6,
        /** How many the score says were matched: all of them, some, or nothing said (none: the result says what to do). */
        matchedWords() {
            const all = this.laid.target.length;
            const n = this.matched?.size ?? 0;
            return n === 0 ? '' : n === all ? t('course.turns.all', { count: all }) : t('course.turns.some', { n: formatNumber(n), count: all });
        },
        /** Notes with no words of their own are numbered, a few of them. */
        numbered: (vm) => vm.turns && !vm.exercise.lights && vm.laid.target.length <= 8 && vm.laid.target.every((n) => !n.choices && (!n.lyric || n.lyric === 'oo')),
        laid: (vm) => layout(vm.exercise, vm.base),
        /**
         * With fixed-Do names (Spanish), the pitches this exercise sings on a solfège syllable over the home note, each
         * with its syllable: those notes are named by it ("mi"), never by a fixed name ("Fa#4") that would contradict it.
         */
        solfaAt: (vm) => (naming() === 'fixed' ? new Map([...(vm.laid.guide ?? []), ...vm.laid.target].filter((n) => isSolfa(n.lyric)).map((n) => [Math.round(n.pitch), n.lyric.replace(/-$/, '')])) : new Map()),
        /** The notes sung in tune so far this take (the lit ones past the lead-in): a boss round's bar reads it live. */
        litTargets: (vm) => [...vm.lit].filter((i) => i >= vm.shown.length - vm.laid.target.length).length,
        beatSeconds: (vm) => 60 / (vm.exercise.tempo ?? 72),
        beatNow: (vm) => vm.position / vm.beatSeconds,
        /** A sight-singing step (`staff`): read from a stave instead of the lane. */
        staffStep: (vm) => !!vm.exercise.staff && vm.mode !== 'try',
        /** A reading line's count-in (`staff.count`, in the time's own beats), clicked on the audio clock after the look. */
        countBeats: (vm) => (vm.staffStep ? Math.max(0, Math.min(8, vm.exercise.staff.count ?? 0)) : 0),
        /** The look still left before the count-in starts (seconds). */
        lookLeft: (vm) => vm.lead - vm.countBeats * vm.beatSeconds,
        /** The count-in's beat being clicked now: 1, 2, 3, 4. */
        countBeat: (vm) => Math.min(vm.countBeats, vm.countBeats - Math.ceil(vm.lead / vm.beatSeconds - 1e-6) + 1),
        /**
         * On a stave, the note sounding or to sing now, lit as the clock reaches it (not by pitch: a cold
         * read is judged after): the guide's while it plays the line (hear it, then sing it), then yours.
         */
        staffLit() {
            if (!this.running || this.lead > 0) return -1;
            const at = (notes) => notes.findIndex((n) => this.beatNow >= n.beat && this.beatNow < n.beat + n.length);
            if (this.phaseKey === 'listen') {
                const heard = this.laid.guide.filter((n) => !n.listenOnly);
                return heard.length === this.laid.target.length ? at(heard) : -1;
            }
            return at(this.laid.target);
        },
        /** What's drawn: the notes heard, and (for a turn) the notes to sing back; trying, just the notes. */
        shown() {
            if (this.mode === 'try') return this.laid.guide;
            // Call and response: while the call plays, its own notes and words, as the shantyman's (or the guide's), not yours.
            if (this.onePass) return this.calling ? this.laid.guide : this.laid.target;
            if (this.exercise.turn !== false) return [...this.laid.guide, ...this.laid.target];
            // Over a drone, the listen-only notes (an echo's call) sit faint at their own beats.
            const heard = this.laid.guide.filter((n) => n.listenOnly);
            return heard.length ? [...heard, ...this.laid.target] : this.laid.target;
        },
        firstTarget: (vm) => vm.shown.length - vm.laid.target.length,
        /**
         * A call and response (`answer`) drawn in one pass, while the call plays: the lane shows the call's notes and words,
         * dimmed as heard-only, then your answer's from your turn (the host, 2026-12-21: Sea shanties' "the notes I heard
         * didn't match the lyrics that were written on the screen").
         */
        calling: (vm) => vm.onePass && !!vm.exercise.answer && vm.running && vm.phaseKey === 'listen',
        /** The notes the lane is framed and labelled for: a call and response's both, so it never jumps at your turn. */
        framed: (vm) => (vm.onePass && vm.exercise.answer ? [...vm.laid.guide, ...vm.laid.target] : vm.shown),
        /** The beats where a chord starts, for `lights: "changes"`. */
        changeBeats: (vm) => new Set((vm.exercise.chords ?? []).map((c) => c.beat)),
        /** `lights: "off"`: nothing drawn or lit while you sing; the notes are still scored. */
        lightsOff: (vm) => vm.exercise.lights === 'off' && vm.mode === 'play',
        /** A cold start's turn (`guide: false`): no pitch shown and nothing lit until it's over. */
        coldTurn: (vm) => vm.exercise.guide === false && vm.running && vm.phaseKey === 'turn',
        /** The camera's frame (js/camera.js): the exercise's notes, tight and centred, never under a fifth and a bit. */
        camFrame() {
            if (!this.laid.partners) return this.ownFrame;
            const notes = [...this.shown, ...this.partnerNotes].filter((n) => Number.isFinite(n.pitch)).map((n) => ({ start: n.beat, end: n.beat + n.length, pitch: n.pitch }));
            return frameFor(notes, 0, { from: -Infinity, to: Infinity, maxSpan: 48 }) ?? this.ownFrame;
        },
        /** Your own notes' frame (and any choices'), before partner lines are fitted in. */
        ownFrame() {
            const choices = this.framed.filter((n) => n.choices).flatMap((n) => n.choices.map((pitch) => ({ ...n, pitch })));
            const notes = [...this.framed, ...choices].filter((n) => Number.isFinite(n.pitch)).map((n) => ({ start: n.beat, end: n.beat + n.length, pitch: n.pitch }));
            return frameFor(notes, 0, { from: -Infinity, to: Infinity, maxSpan: 48 }) ?? { centre: 60, span: CAMERA.minSpan };
        },
        /**
         * Partner lines' notes as drawn: folded into the octave of your own line (as your voice is), so
         * a voice an octave away sits beside your notes and never spreads the lane over three octaves.
         * The one-pass lane folds the turn back onto the notes heard: only the partners under your turn.
         */
        partnerNotes() {
            const centre = this.ownFrame.centre;
            const from = this.onePass ? this.laid.turnFrom : -Infinity;
            return (this.laid.partners ?? []).flatMap((line) =>
                line.notes
                    .filter((n) => n.beat + n.length > from + 1e-6)
                    .map((n) => {
                        const beat = Math.max(n.beat, from);
                        return { ...n, beat, length: n.beat + n.length - beat, pitch: n.pitch + 12 * Math.round((centre - n.pitch) / 12) };
                    }),
            );
        },
        low: (vm) => vm.camFrame.centre - vm.camFrame.span / 2,
        high: (vm) => vm.camFrame.centre + vm.camFrame.span / 2,
        height: (vm) => (vm.turns ? (vm.width >= 560 ? Math.max(300, Math.min(460, Math.round(innerHeight * 0.46))) : Math.max(112, Math.min(270, innerHeight - (vm.laneTop || 200) - TURN_BELOW))) : Math.round(Math.min(300, Math.max(200, vm.camFrame.span * (vm.width >= 560 && vm.labelled ? 30 : 26))))),
        rowH: (vm) => (vm.height - 2 * vm.pad) / vm.camFrame.span,
        /** Room above and below the rows (labelled: half a brick, so none is cut off), and before them (the names). */
        pad: (vm) => (vm.labelled ? 26 : 8),
        /** Labelled, a turn draws its notes once and the playhead crosses them twice: listening, then singing back (Hillel's warm-up design). */
        onePass: (vm) => vm.labelled && vm.exercise.turn !== false && vm.mode !== 'try',
        /** The beats across the lane: the whole run, or one pass. */
        span: (vm) => (vm.onePass ? Math.max(vm.laid.end - vm.laid.turnFrom, vm.exercise.answer ? vm.laid.turnFrom - 0.5 : 0) : vm.laid.end),
        edge: (vm) => (vm.labelled ? 44 : 8),
        /** The pitches the exercise uses, for the labelled rows. */
        pitchesUsed() {
            return [...new Set(this.framed.map((n) => n.pitch).filter(Number.isFinite))];
        },
        /** Each name on its line; where two lines are nearer than a name is tall, both lower and moved just clear of each other. */
        nameStyle(vm) {
            const at = vm.pitchesUsed.map((p) => ({ p, y: vm.y(p) })).sort((a, b) => a.y - b.y);
            const nearest = Math.min(Infinity, ...at.slice(1).map((n, i) => n.y - at[i].y));
            if (nearest >= NAME_H + 1) return new Map(at.map(({ p, y }) => [p, { top: `${y}px` }]));
            const h = Math.max(18, Math.floor(nearest) - 1);
            const tops = at.map((n) => n.y);
            // Two that touch give way equally, a few times over for a run of half steps.
            for (let turn = 0; turn < 8; turn++) {
                for (let i = 1; i < tops.length; i++) {
                    const over = h + 1 - (tops[i] - tops[i - 1]);
                    if (over > 0) { tops[i - 1] -= over / 2; tops[i] += over / 2; }
                }
            }
            return new Map(at.map(({ p }, i) => [p, { top: `${tops[i].toFixed(1)}px`, '--h': `${h}px` }]));
        },
        /** The notes as rings on a dotted path: a few short sounds or note names, and no other voice (else bars, as Sing's). */
        ringed(vm) {
            if (!vm.labelled || vm.turns || vm.laid.partners?.length || vm.shown.length > 40) return false;
            return !vm.shown.some((n) => n.choices || !Number.isFinite(n.pitch) || (n.lyric ?? '').length > 3) && (!vm.exercise.lights || vm.exercise.lights === 'on');
        },
        ringSize: (vm) => Math.round(Math.max(20, Math.min(38, vm.pxPerBeat * Math.min(1, ...vm.shown.map((n) => n.length)) + 2))),
        ringWay(vm) {
            // In the order they're heard, and a call and its answer each a path of its own (`shown` has a call's notes first).
            const notes = [...vm.shown].sort((a, b) => a.beat - b.beat);
            return notes.map((n, i) => {
                const x = vm.x(n.beat) + Math.min(vm.ringSize, vm.x(n.beat + n.length) - vm.x(n.beat)) / 2;
                return `${i && !!n.listenOnly === !!notes[i - 1].listenOnly ? 'L' : 'M'}${x.toFixed(1)} ${vm.y(n.pitch).toFixed(1)}`;
            }).join(' ');
        },
        /** Your voice so far, as its red line: only what's on the lane now. */
        trailRun(vm) {
            void vm.bead;
            return trailPath(vm.trail ?? [], (p) => {
                const beat = p.at / vm.beatSeconds;
                const x = beat < vm.passStart ? -99 : vm.x(beat);
                return x < -20 ? null : [x, vm.y(vm.inFrame(p.midi))];
            });
        },
        passStart: (vm) => (vm.onePass && vm.beatNow >= vm.laid.turnFrom - 1e-6 ? vm.laid.turnFrom : 0),
        /** Wait for me's: the last second and a half, running back from the dot. */
        trailWait(vm) {
            void vm.bead;
            const now = performance.now() / 1000;
            return trailPath(vm.trail ?? [], (p) => (now - p.at > 1.5 ? null : [(vm.beadX / 100) * vm.width - (now - p.at) * 90, vm.waitY(vm.inWaitOctave(p.midi))]));
        },
        heardWait: (vm) => vm.running && vm.liveWait !== null,
        waitHeight: () => 232,
        /** The bricks: big and chunky, as in the arcade lanes (Hillel), taller as the frame zooms in. */
        barH: (vm) => Math.round(Math.max(34, Math.min(48, vm.rowH * 1.5))),
        /**
         * A beat across: never under 48 px, so a brick is exactly its note's length and never covers
         * the next (31's finding: at a phone's width a beat had 20 px, or 8 for a long tune). A longer
         * exercise scrolls, the playhead held at 35% across.
         */
        // Labelled (the warm-up's short pattern), down to 22 px a beat so the whole pass fits, a phone's too; and to 16 when
        // that's what fits it whole (the five-note scale's held "oo" ran off a 390 px phone: the finish-line audit). A pass
        // too long even at 16 keeps 22 and scrolls, as before.
        pxPerBeat(vm) {
            const fit = ((vm.width || 320) - vm.edge - 8) / vm.span;
            if (!vm.labelled) return Math.max(MIN_BEAT_PX, fit);
            return fit >= LABELLED_SQUEEZE_PX ? fit : LABELLED_BEAT_PX;
        },
        scrollX() {
            const width = this.width || 320;
            const content = this.edge + 8 + this.pxPerBeat * this.span;
            if (content <= width || !this.running) return 0;
            return Math.max(0, Math.min(content - width, this.edge + this.passBeat(this.beatNow) * this.pxPerBeat - width * PLAYHEAD_AT));
        },
        /** The lane runs on past its right edge (a longer exercise, not yet scrolled to its end). */
        moreRight() {
            const width = this.width || 320;
            return this.edge + 8 + this.pxPerBeat * this.span - this.scrollX > width + 4;
        },
        rows: (vm) => Array.from({ length: Math.floor(vm.high + 0.5) - Math.ceil(vm.low - 0.5) + 1 }, (_, i) => Math.ceil(vm.low - 0.5) + i),
        /**
         * The sung words that don't fit inside their notes, each just above its note's start: one per note drawn (the pass heard
         * and the pass sung back share a place), and left out where it would run into the one before it at about the same height.
         */
        wordsAbove() {
            if (!this.labelled) return [];
            const placed = new Map();
            const font = `600 12px/16px ${getComputedStyle(this.$el ?? document.body).fontFamily}`; // measured and drawn in this one font
            this.shown.forEach((n, i) => {
                const text = n.lyric?.trim().replace('--', '-'); // a word's own hyphen, "a--"
                if (!text || n.choices || this.labelFits(n) || this.drawn(n, i) !== 'full' || (this.exercise.guide === false && !this.revealed && !n.listenOnly)) return;
                const x = this.x(n.beat);
                const width = textWidth(text, font);
                const place = this.place(n);
                placed.set(Math.round(x), { key: i, x: x - 2, y: place.y - 17, below: place.y + place.h + 1, text, width, font, room: place.w * 0.6 });
            });
            const kept = [];
            // Clear of the word before it at about the same height: moved on a little, while it's still over its own note.
            const at = (w, y) => {
                const before = kept.filter((k) => Math.abs(y - k.y) < 16).at(-1);
                const x = before ? Math.max(w.x, before.x + before.width + 10) : w.x;
                // Nor over another note's ring: the one a half step above is close by.
                const r = this.ringSize / 2;
                if (this.ringed && this.shown.some((n) => { const left = this.x(n.beat); const mid = this.y(n.pitch); return left > w.x - 2 * r && left < w.x && x < left + 2 * r && y + 16 > mid - r + 3 && y < mid + r - 3; })) return null;
                return x - w.x > w.room ? null : { ...w, x, y };
            };
            // A dense run (the shantyman's "What shall we do"): a word with no room above its note goes just under it, so
            // every word is read and none is dropped (the coordinator, 2026-12-21).
            for (const w of [...placed.values()].sort((a, b) => a.x - b.x)) {
                const word = at(w, w.y) ?? at(w, w.below);
                if (word) kept.push(word);
            }
            return kept;
        },
        // ---- Wait for me's view ----
        waitIndex: (vm) => vm.waiting?.index ?? 0,
        waitNote: (vm) => vm.laid.guide[vm.waiting?.index ?? 0] ?? null,
        waitDone: (vm) => vm.waitFoundAll || !!vm.waiting?.done,
        waitFound: (vm) => (vm.waiting?.found ?? []).map((f) => f.index),
        /** Your voice in the note's octave (a man on an alto line sits on its note). */
        liveWait: (vm) => vm.inWaitOctave(vm.bead?.midi ?? null),
        onNote() {
            const heard = this.inWaitOctave(this.live);
            return this.running && heard !== null && Math.abs(heard - this.waitNote.pitch) * 100 <= (STRICTNESS[this.strictness] ?? STRICTNESS.relaxed);
        },
        /** The bar fills only while you're on the note. */
        fill: (vm) => (vm.waiting ? Math.min(1, vm.waiting.held / HOLD_TO_LIGHT) : vm.waitDone ? 1 : 0),
        beadX: () => 25,
        waitHeadline() {
            if (this.waitDone) return t('course.wait.done');
            if (!this.running) return t('course.wait.ready');
            return this.onNote ? t('course.wait.hold') : t('course.wait.find', { note: this.name(this.waitNote.pitch) });
        },
        waitLine() {
            const count = this.laid.guide.length;
            if (this.waitDone) return t('course.wait.doneLine', { count });
            if (!this.running) return t('course.wait.readyLine', { count });
            if (this.onNote) return t('course.wait.holdLine', { note: this.name(this.waitNote.pitch) });
            // The note's own sound when it has one ("oo", a word), never an "ah" the guide doesn't sing (the courses lead's
            // first-week read, 2026-11-14: lesson 2's guide sang "oo" under "Hum or sing 'ah'").
            const word = this.waitNote?.lyric?.trim().replace('--', '-');
            return word ? t('course.wait.findLine', { word }) : t('course.wait.findLineAny');
        },
        waitLabel() {
            return this.waitNote ? t('course.wait.label', { note: this.name(this.waitNote.pitch), percent: Math.round(this.fill * 100) }) : '';
        },
        /** The live voice, folded into the frame's octave (a man on a treble line sits on its notes). */
        liveShown() {
            if (!this.bead) return null;
            return this.inFrame(this.bead.midi);
        },
        phaseKey() {
            if (this.mode === 'try') return 'wait';
            if (this.turns && !this.onBeat) return this.stage === 'sing' ? 'turn' : 'listen';
            return this.beatNow < this.laid.turnFrom - 1e-6 ? 'listen' : 'turn';
        },
        /** Something plays while the learner sings: through a speaker, the mic would hear it too. */
        /** The ring meter shows on a scored take of a `tuning` step, never through a speaker (the mic hears the chord too). */
        tuning: (vm) => !!vm.exercise.tuning && vm.mode === 'play' && !vm.speaker,
        soundsUnder: (vm) => vm.mode === 'try' || !!vm.exercise.drone || !!vm.exercise.chords || !!vm.exercise.with?.length || vm.underTakes.length > 0,
        /** The round button's icon says what it does (Hillel): Play to hear, the mic to sing. */
        startIcon: (vm) => (vm.mode === 'listen' ? 'play' : 'mic'),
        startLabel: (vm) => (vm.mode === 'listen' ? t('course.tap.listen') : vm.mode === 'try' ? t('course.tap.try') : t('course.tap.sing')),
        /**
         * The lane for a screen reader: the notes to sing, as before. With hidden lights (`off`,
         * `late`, `changes`) it never names what the lane hides, only how many notes to find by ear;
         * a note with `choices` names every choice; partner voices are counted.
         */
        label() {
            const lights = this.exercise.lights ?? 'on';
            const voices = this.laid.partners?.length ? t('harmony.laneVoices', { count: formatNumber(this.laid.partners.length) }) : '';
            if (this.mode === 'play' && ['off', 'late', 'changes'].includes(lights)) return [t('harmony.laneByEar', { count: formatNumber(this.laid.target.length) }), voices].filter(Boolean).join(' ');
            const notes = this.laid.target.map((n) => (n.choices ? t('harmony.laneChoice', { notes: n.choices.map((c) => this.name(c)).join(t('harmony.laneOr')) }) : this.name(n.pitch))).join(', ');
            return [t('course.notesLabel', { notes }), voices].filter(Boolean).join(' ');
        },
    },
    watch: {
        statusWords(words) {
            this.$emit('status', words);
        },
        litTargets(count) {
            this.$emit('lit', count);
        },
        turnStage(now) {
            if (this.turns) this.$emit('stage', now);
        },
    },
    created() {
        // The staff reader loads on demand (lesson-steps.js): fetched now, so it's there before a count-in, in any screen.
        if (this.exercise?.staff) ReadStave.prefetch();
    },
    mounted() {
        // The lane's width, kept as it changes: read once at the first render it was 0 (the box not
        // laid out yet), so the notes sat squashed in a corner until something redrew them.
        // With turns the lane is one column of it, on a wide screen.
        const measure = () => {
            const lane = this.$el?.querySelector?.('.lane-stage');
            this.width = (lane ?? this.$el)?.clientWidth ?? 0;
            // Where the lane starts on the page: a title of two lines, or a long Spanish one, leaves it less room.
            if (lane && this.turns) this.laneTop = Math.round(lane.getBoundingClientRect().top + scrollY);
        };
        this.resize = new ResizeObserver(measure);
        this.resize.observe(this.$el);
        measure();
        document.fonts?.ready.then(measure, () => {});
    },
    unmounted() {
        this.resize?.disconnect();
        cancelAnimationFrame(this.frame);
        if (this.running) engine.stop().catch((error) => console.warn('The exercise did not stop cleanly', error));
        [...engine.parts.keys()].filter((id) => id.startsWith('ex:')).forEach((id) => engine.removePart(id));
    },
    methods: {
        /** Asked about headphones this visit (or told not to ask): the speaker's line is said only then (storage, so read each time). */
        answered: () => listening() !== null,
        /** Whether a brick's whole word (its syllable or its note's name) fits it. */
        labelFits(n) {
            if (this.ringed) return this.ringSize >= 30;
            return n.length * this.pxPerBeat - 2 >= String(this.noteWord(n)).length * (this.labelled ? 7 : LABEL_CHAR_PX) + LABEL_PAD_PX;
        },
        /** A note's name as the singer reads it; a solfège step's own syllable in a fixed-Do language (solfaAt). */
        name(pitch) {
            return this.solfaAt.get(Math.round(pitch)) ?? midiName(pitch);
        },
        headphonesOn(never) {
            tabStorage.set('stackapella.headphones', '1');
            if (never) local.set('stackapella.headphones.never', '1');
            this.asking = false;
            this.start(this.asked ?? {});
        },
        useSpeaker() {
            tabStorage.set('stackapella.speaker', '1');
            this.asking = false;
            this.start(this.asked ?? {});
        },
        x(beat) {
            return this.edge + this.passBeat(beat) * this.pxPerBeat - this.scrollX;
        },
        /** A beat's place in the pass drawn: one pass, the turn's beats fold back onto the notes heard. */
        passBeat(beat) {
            return this.onePass && beat >= this.laid.turnFrom - 1e-6 ? beat - this.laid.turnFrom : beat;
        },
        /** A voice's pitch as the lane shows it: in the octave you sing in, learned as Sing learns it, and at the frame's edge when far off. */
        inFrame(midi) {
            return onLane(midi, this.octave?.offset, this.low, this.high);
        },
        ringStyle(n, i) {
            const left = this.x(n.beat);
            const wide = this.x(n.beat + n.length) - left - BRICK_GAP;
            const size = this.ringSize;
            return { left: `${left}px`, top: `${this.y(n.pitch)}px`, width: `${wide > size * 1.5 ? wide : size}px`, height: `${size}px`, '--ring': `${Math.max(3, Math.round(size / 6.3))}px` };
        },
        y(pitch) {
            return this.pad + (this.high - pitch) * this.rowH;
        },
        /** A note's place, for its brick (js/glass.js, drawn by Gems) and the words over it. */
        place(n) {
            return { x: this.x(n.beat), y: this.y(n.pitch) - this.barH / 2, w: this.x(n.beat + n.length) - this.x(n.beat) - BRICK_GAP, h: this.barH };
        },
        bar(n, i) {
            const { x, y, w, h } = this.place(n);
            const state = this.brickState(n, i);
            const ink = state.ghost ? 'color-mix(in oklab, var(--color-cream) 80%, transparent)' : state.dim ? 'var(--color-muted)' : gemInk(this.turns ? this.turnColor(n, i) : this.color);
            return { left: `${x}px`, width: `${w}px`, top: `${y}px`, height: `${h}px`, color: ink };
        },
        /** A note only to listen to (the guide before your turn) is dashed; one to sing is a gem, alive as it comes, is sung, or is missed. */
        brickState(n, i) {
            if (n.listenOnly || this.calling) return { ghost: true };
            const toSing = this.mode === 'listen' || this.mode === 'try' || this.exercise.turn === false || i >= this.shown.length - this.laid.target.length;
            if (!toSing) return { ghost: true };
            // The spec's states (docs/glass-spec.md 1, 4), each envelope from the audio clock's beat: the next note's glow
            // over its last min(0.45 s, 1 beat), the ring's onset, the settle of a past note not hit.
            const heard = this.turns && this.phaseKey === 'listen' && !this.exercise.answer ? this.laid.turnFrom : 0; // the notes being listened to are drawn where they'll be sung
            const now = this.running && this.beatNow + heard >= n.beat && this.beatNow + heard < n.beat + n.length;
            const past = this.running && this.beatNow >= n.beat + n.length;
            const next = this.running && !now && n.beat > this.beatNow && !this.shown.some((m, k) => k !== i && m.beat > this.beatNow && m.beat < n.beat);
            const lit = this.litNow(i);
            const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
            const into = (this.beatNow + heard - n.beat) * this.beatSeconds;
            const after = (this.beatNow - n.beat - n.length) * this.beatSeconds;
            const lead = Math.min(GEM.motion.nextS, this.beatSeconds);
            const ahead = (n.beat - this.beatNow) * this.beatSeconds;
            const ring = now ? (still ? 1 : 1 - (1 - Math.min(1, into / (GEM.motion.onsetMs / 1000))) ** 4) : 0;
            const ramp = next && ahead < lead ? (still ? 1 : (1 - ahead / lead) ** 2) : 0;
            const settle = past && !lit ? (still ? 1 : 1 - (1 - Math.min(1, after / (GEM.motion.settleMs / 1000))) ** 5) : 0;
            return { settle, rim: now, ringT: ring, glow: now ? GEM.level.next + (GEM.level.now - GEM.level.next) * ring : GEM.level.next * ramp, hitAt: lit ? this.hitAt[i] : null };
        },
        /**
         * How a note is drawn under the exercise's `lights` (Improvising a harmony): "full", "faint"
         * (an outline with no word) or "hidden". Every note is still scored; a note you've lit is
         * always drawn in full. "fade": the second half of your notes faint; "changes": only the notes
         * that start on a chord change; "late": a note shows once you've been off it for a beat;
         * "off": none. Notes to listen to, and every note when only listening, are always drawn.
         */
        drawn(n, i) {
            const lights = this.exercise.lights ?? 'on';
            if (lights === 'on' || this.mode !== 'play' || i < this.firstTarget || n.listenOnly || this.litNow(i)) return 'full';
            const k = i - this.firstTarget;
            if (lights === 'fade') return k >= this.laid.target.length / 2 ? 'faint' : 'full';
            if (lights === 'changes') return this.changeBeats.has(n.beat) ? 'full' : 'hidden';
            if (lights === 'late') return this.running && this.beatNow >= n.beat + 1 ? 'full' : 'hidden';
            return 'hidden';
        },
        /** A note's word: its lyric or its name; none for a choice (its pitches are drawn) or during a cold start. */
        noteWord(n) {
            if (n.choices || (this.exercise.guide === false && !this.revealed && !n.listenOnly)) return n.lyric?.replace('--', '-') || '';
            return n.lyric?.replace('--', '-') || this.name(n.pitch);
        },
        /** A note with `choices`: a brick per pitch, the one you sang lit, any that would make parallel fifths or octaves dimmed. */
        choiceBricks(n, i) {
            const state = this.brickState(n, i);
            const open = this.openChoicesAt(i);
            const past = this.running && this.beatNow >= n.beat + n.length;
            return n.choices.map((pitch) => {
                const chosen = this.chosen[i] === pitch;
                return { ...this.place({ ...n, pitch }), color: this.color, ...state, settle: !open.includes(pitch) || (past && !chosen) ? 1 : 0, glow: chosen ? GEM.level.now : state.rim ? GEM.level.next : 0, hitAt: chosen ? state.hitAt : null };
            });
        },
        /** The choices still open at shown note `i`, after the note you sang before it (js/harmony.js), against the first partner line. */
        openChoicesAt(i) {
            const n = this.shown[i];
            const k = i - this.firstTarget;
            const cantus = this.laid.partners?.[0]?.notes;
            // Only Counterpoint's choice steps dim (no chords, no drone): elsewhere the partner is the tune, and the words say
            // every choice works (the courses audit, harmony.md F9).
            if (!cantus || k <= 0 || this.exercise.chords || this.exercise.drone) return n.choices;
            const before = this.laid.target[k - 1];
            const now = pitchAt(cantus, n.beat + n.length / 2);
            const then = pitchAt(cantus, before.beat + before.length / 2);
            if (now === null || then === null) return n.choices;
            return openChoices(n.choices, now, { sung: this.chosen[i - 1] ?? null, cantus: then });
        },
        /** The pitch the live voice is on for target note `k` (any open choice), or null. */
        landedOn(k, cents) {
            const n = this.laid.target[k];
            const options = n.choices ? this.openChoicesAt(this.firstTarget + k) : [n.pitch];
            // Of the options the voice is on, the octave nearest it (low do and high do are both on do: harmony.md F6).
            const on = options.filter((p) => onNote(this.live, p, cents));
            return on.length ? on.reduce((best, p) => (Math.abs(this.live - p) < Math.abs(this.live - best) ? p : best)) : null;
        },
        /** Room for the word and a tick (a short note shows its word alone, centred). */
        wide(n) {
            return this.x(n.beat + n.length) - this.x(n.beat) >= 72;
        },
        /** With turns, a note's colour says where it is: quiet, sounding, being sung, or matched (which has its tick too). */
        turnColor(n, i) {
            if (this.litNow(i)) return 'var(--color-good)';
            if (!this.brickState(n, i).rim) return 'var(--color-line)';
            return this.phaseKey === 'listen' ? this.color : 'var(--color-accent)';
        },
        /** A numbered note's words: its number, with its sound where that fits. */
        numberWord(n, i) {
            const number = formatNumber(i + 1);
            return n.lyric && n.length * this.pxPerBeat >= 60 ? t('course.turns.note', { n: number, sound: n.lyric.replace('--', '-') }) : number;
        },
        litNow(i) {
            if (this.calling) return false;
            if (this.turns) return (this.stage === 'done' && this.matched ? this.matched : this.ticked).has(i - this.firstTarget);
            return this.lit.has(i);
        },
        /** Wait for me's pills: a note found (or every note, once done). */
        pillDone(i) {
            return this.waitDone || this.waitFound.includes(i);
        },
        /** Wait for me's lane: a pitch's height, the note in the middle and six semitones either way. */
        waitY(midi) {
            const off = Math.max(-6, Math.min(6, midi - this.waitNote.pitch));
            return this.waitHeight / 2 - off * 13;
        },
        /** Wait for me again, from the first note. */
        async startOver() {
            if (this.running) await this.stop();
            this.waitFoundAll = false;
            this.start();
        },
        /** A note lit just now: its sparkles' start. */
        markHit(i) {
            this.hitAt = { ...this.hitAt, [i]: performance.now() };
        },
        /**
         * The bonus for notes in a row (docs/game-elements-plan.md; docs/game-feel-plan.md): each note lit while a run of 10
         * or more holds adds its rate in XP to this exercise's award (1, then 2 from 20 in a row and 3 from 30). Nothing is said
         * while singing (docs/one-look-ux.md): the result has the longest run, and the lesson's XP has the bonus inside it.
         */
        comboStep() {
            // Only where the bonus is paid (a lesson's own step, `earnsBonus`), never the workout's rounds.
            if (!this.earnsBonus || this.combo < BONUS_FROM) return;
            this.bonus += bonusRate(this.combo);
        },
        // ---- Wait for me: one note at a time, each placed on the audio clock when the last is found ----
        /** Give me my note (`giveNote` on a step sung on your own): the note now or next, quietly, once, over the take; it never costs stars. */
        giveNote() {
            const note = noteToGive(this.laid.target, this.beatNow);
            if (!note) return;
            const samples = renderPart([{ beat: 0, length: 1, pitch: note.pitch }], { bpm: 60, sampleRate: engine.sampleRate });
            for (let i = 0; i < samples.length; i++) samples[i] *= GIVEN_NOTE_LEVEL;
            engine.preview(samples, engine.sampleRate);
        },
        playNote(index) {
            const sr = engine.sampleRate;
            const bpm = this.exercise.tempo ?? 72;
            const note = this.laid.guide[index];
            // Through a speaker, the note plays for a beat and goes quiet, so the mic hears only you.
            const length = this.speaker ? Math.min(note.length, 1) : HELD_BEATS;
            engine.setPart('ex:guide', renderPart([{ beat: 0, length, pitch: note.pitch }], { bpm, sampleRate: sr, human: 'guide' }), sr, { volume: 0.7, pan: 0, audible: true, offsetSeconds: 0 });
            if (this.exercise.drone && !this.speaker) {
                engine.setPart('ex:drone', renderPart([{ beat: 0, length: HELD_BEATS, pitch: this.base + this.exercise.drone.step }], { bpm, sampleRate: sr }), sr, { volume: 0.45, pan: 0, audible: true, offsetSeconds: 0 });
            }
            engine.play({ fromSeconds: 0, bpm, leadSeconds: leadSeconds() });
            this.position = note.beat * this.beatSeconds;
        },
        skipNote() {
            if (this.waiting.index === this.laid.guide.length - 1) {
                this.stop();
                return;
            }
            this.waiting = { ...startWaiting(), index: this.waiting.index + 1, best: this.waiting.best, found: this.waiting.found };
            this.combo = 0;
            this.playNote(this.waiting.index);
        },
        /**
         * Partner lines (`with`) sound on the engine's clock, like the drone; through a speaker they rest from `until` (the
         * scored turn), but for calls in your rests (speakerPartnerNotes), kept in `callSpans` so the mic's hearing of them
         * is never taken for you.
         */
        setPartners(until, { bpm, sampleRate }) {
            this.callSpans = [];
            (this.laid.partners ?? []).forEach((line, i) => {
                const { notes, calls } = speakerPartnerNotes(line.notes, this.laid.target, until, this.beatSeconds);
                this.callSpans.push(...calls);
                if (notes.length) engine.setPart(`ex:with${i}`, renderPart(notes, { bpm, sampleRate, human: 'guide', seed: 20 + i }), sampleRate, { volume: line.volume, pan: 0, audible: true, offsetSeconds: 0 });
            });
        },
        /**
         * Hear it together: your take with every partner line, an earlier take you sang over
         * (`under`), and the drone you sang against (onboarding step 7: "you and one other note,
         * ringing"), mixed in on the same timeline (frame 0 is beat 0); a take at another sample rate
         * is converted, never assumed.
         */
        together(take) {
            const bpm = this.exercise.tempo ?? 72;
            const samples = Float32Array.from(take.samples);
            const span = this.exercise.drone ? droneSpan(this.laid, this.exercise, this.laid.end) : null;
            const drone = span ? { from: Math.max(0, span.from), to: span.to } : null; // the take is from beat 0: the lead's drone isn't in it
            if (drone && drone.to > drone.from) {
                const voice = renderPart([{ beat: drone.from, length: drone.to - drone.from, pitch: this.base + this.exercise.drone.step }], { bpm, sampleRate: take.sampleRate });
                const { fadeAfter, fadeOver } = this.exercise.drone;
                if (fadeAfter != null) fadeOut(voice, take.sampleRate, fadeAfter * this.beatSeconds, (fadeOver ?? 4) * this.beatSeconds);
                for (let i = 0; i < Math.min(samples.length, voice.length); i++) samples[i] += voice[i] * DRONE_UNDER;
            }
            (this.laid.partners ?? []).forEach((line) => {
                const voice = renderPart(line.notes, { bpm, sampleRate: take.sampleRate });
                for (let i = 0; i < Math.min(samples.length, voice.length); i++) samples[i] += voice[i] * line.volume;
            });
            if (this.underTakes.length) {
                // Every layer, looped as it played (frame 0 is beat 0 for the take and the layers alike).
                const under = underMix(this.underTakes, { beatSeconds: this.beatSeconds, sampleRate: take.sampleRate, seconds: samples.length / take.sampleRate });
                for (let i = 0; i < Math.min(samples.length, under.length); i++) samples[i] += under[i];
            }
            // Several voices on top of yours can pass full scale: brought down together, never clipped.
            const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
            if (peak > MIX_PEAK) for (let i = 0; i < samples.length; i++) samples[i] *= MIX_PEAK / peak;
            return { samples, sampleRate: take.sampleRate };
        },
        /**
         * Two lines, measured (js/harmony.js): the notes you were pulled onto a partner's (only when
         * you could hear them: never on a speaker), the line you chose, and its checklist against the
         * first partner.
         */
        harmonyOf(track, target) {
            const partners = (this.laid.partners ?? []).map((line) => line.notes);
            const chose = target.some((n) => n.choices);
            if (!partners.length && !chose) return null;
            const pulled = partners.length && !this.speaker ? pulls(track, target, partners, { beatSeconds: this.beatSeconds, cents: STRICTNESS[this.strictness] ?? STRICTNESS.relaxed }) : null;
            const result = { pulls: pulled, withPartners: partners.length > 0, heardPartners: partners.length > 0 && !this.speaker };
            if (chose && partners.length) {
                const line = target.map((n) => n.pitch);
                const cantus = target.map((n) => pitchAt(partners[0], n.beat + n.length / 2));
                if (cantus.every((p) => p !== null)) result.checks = { ...speciesChecks(line, cantus), motion: compareLines(line, cantus).counts };
            }
            return result;
        },
        /** A live reading's note, moved for a whistle to the octave nearest `around` (js/whistle.js foldLive). */
        foldLive(midi, around) {
            return this.exercise.whistle ? foldLive(midi, around) : midi;
        },
        /** A pitch in the octave of the note waited for, or null. */
        inWaitOctave(midi) {
            return midi === null || !this.waitNote ? null : midi + 12 * Math.round((this.waitNote.pitch - midi) / 12);
        },
        /** Your voice as it's drawn (Sing's own smoothing and loudness, so it never blinks); what's judged is `live`, the reading itself. */
        showVoice(reading) {
            const now = performance.now();
            const dt = Math.min(0.25, (now - (this.beadAt ?? now)) / 1000);
            this.beadAt = now;
            this.beadLine = stepDisplay(this.beadLine ?? pitchDisplay(), { midi: this.live, dt });
            this.beadLoud = loudnessStep(this.beadLoud ?? {}, reading?.loudness, this.live !== null, dt);
            // The trail: where your voice has been, a point every sixteenth of a second (a gap where nothing was heard).
            const at = this.waiting ? now / 1000 : this.position;
            if (!this.trail?.length || at - this.trail.at(-1).at >= 0.06 || at < this.trail.at(-1).at) this.trail = [...(this.trail ?? []).slice(-400), { at, midi: this.live === null ? null : this.beadLine.shown }];
            this.bead = this.beadLine.shown === null ? null : { midi: this.beadLine.shown, style: { opacity: this.beadLine.alpha, '--bead-level': this.beadLoud.level.toFixed(2) } };
        },
        startWaiting() {
            this.waiting = startWaiting();
            this.combo = 0;
            this.playNote(0);
            const cents = STRICTNESS[this.strictness] ?? STRICTNESS.relaxed;
            let last = performance.now();
            const tick = () => {
                if (!this.waiting) return; // stopped, or left: nothing to wait for
                const now = performance.now();
                const dt = Math.min(0.1, (now - last) / 1000);
                last = now;
                const frame = engine.inputFrame();
                const reading = frame ? trackFrame(frame, engine.sampleRate, this.liveRange) : null;
                this.live = reading?.hz ? this.foldLive(hzToMidi(reading.hz), this.laid.guide[this.waiting.index]?.pitch) : null;
                this.showVoice(reading);
                this.voiced(reading);
                const { state, event } = heardFrame(this.waiting, this.laid.guide, this.live, dt, cents);
                if (event) {
                    const found = state.found.at(-1);
                    this.lit = new Set([...this.lit, found.index]);
                    this.markHit(found.index);
                    this.combo = state.combo;
                    this.bestCombo = Math.max(this.bestCombo ?? 0, this.combo);
                    this.comboStep();
                }
                this.waiting = state;
                if (event === 'done') {
                    this.stop();
                    return;
                }
                if (event === 'lit') this.playNote(state.index);
                this.frame = requestAnimationFrame(tick);
            };
            this.frame = requestAnimationFrame(tick);
        },
        /** The one button, with turns: hear the notes, then sing them, then sing them again; or stop. */
        go() {
            if (this.running) this.stop();
            else if (this.onBeat) this.start();
            else if (this.stage === 'idle') this.hearTurn();
            else this.singTurn();
        },
        /** Hear the notes (again): nothing is recorded, so the mic isn't needed yet. */
        async hearTurn() {
            if (this.scoring) return;
            if (this.running) await this.stop();
            this.start(this.onBeat ? {} : { only: 'listen' });
        },
        async singTurn() {
            if (this.scoring || this.noMore) return;
            if (this.running && this.phaseKey === 'turn') return;
            if (this.running) await this.stop();
            this.start(this.onBeat ? {} : { only: 'sing' });
        },
        /** `only`, with turns: the part of the run played, `listen` (the notes) or `sing` (your turn, recorded). */
        async start({ guided = false, only = null } = {}) {
            this.asked = { guided, only }; // what to start, once a question is answered
            if (this.turns && guided && !this.onBeat) only = 'sing';
            hush(); // a clip still playing above
            this.error = null;
            this.combo = 0;
            this.bonus = 0;
            this.withGuide = false;
            // Wait for me (try) is never asked: unanswered, it goes as through a speaker, each note playing
            // and then quiet while you sing, which suits any setup (onboarding review 2, 8: lesson 2 asked
            // with nothing playing under you). Nor is a step that only listens for a voice (`score: "heard"`, Your first song's
            // parts): unanswered, the other parts play as it's heard first and rest while it's sung, so the take is only you.
            const unasked = this.mode === 'try' || this.exercise.score === 'heard' || only === 'listen'; // (listening records nothing)
            const askAgain = !!this.headphonesFor && listening() === 'speaker' && tabStorage.get(HEADPHONES_ASKED) !== this.headphonesFor;
            if (this.mode !== 'listen' && !unasked && this.soundsUnder && (!listening() || askAgain)) {
                if (this.headphonesFor) tabStorage.set(HEADPHONES_ASKED, this.headphonesFor);
                this.asking = true;
                return;
            }
            this.speaker = listening() === 'speaker' || (unasked && this.mode !== 'listen' && !listening());
            // A second tap while the mic opens (slow on iOS) would start a second run over the first (Sentry JAVASCRIPT-D).
            if (this.starting) return;
            this.starting = true;
            try {
                await unlock();
                if (this.mode !== 'listen' && only !== 'listen' && !(await readyMic())) return;
            } catch (error) {
                showMicHelp(error, () => this.start(this.asked ?? {}));
                return;
            } finally {
                this.starting = false;
            }
            // Singing with the guide only once nothing can stop the take: a blocked start never leaves the next one guided.
            this.withGuide = guided && this.mode === 'play';
            const sr = engine.sampleRate;
            const bpm = this.exercise.tempo ?? 72;
            const { guide, target, end } = this.laid;
            [...engine.parts.keys()].forEach((id) => engine.removePart(id));
            engine.projectId = null; // a project opened later loads its own parts again
            if (this.mode === 'try') {
                this.lit = new Set();
                this.hitAt = {};
                this.running = true;
                this.startedAt = performance.now();
                this.startWaiting();
                return;
            }
            // The guide sings the notes to listen to, and any listen-only ones (heardNotes).
            const heard = this.withGuide ? [...heardNotes(this.laid, this.exercise, this.mode), ...target] : heardNotes(this.laid, this.exercise, this.mode);
            if (heard.length) engine.setPart('ex:guide', renderPart(heard, { bpm, sampleRate: sr, human: 'guide' }), sr, { volume: this.mode === 'try' ? 0.6 : 1, pan: 0, audible: true, offsetSeconds: 0 });
            // Through a speaker, the drone and chords rest while a scored turn is sung: the mic must hear only the voice.
            const under = this.speaker && this.mode === 'play' ? this.laid.turnFrom : end;
            // A reading line shows still for its `look` seconds first, on the audio clock (the lead before beat 0).
            const look = this.staffStep ? Math.max(0, Math.min(10, this.exercise.staff.look ?? 4)) : 0;
            const drone = droneSpan(this.laid, this.exercise, under, look / this.beatSeconds + this.countBeats);
            if (this.exercise.drone && drone.to > drone.from) {
                const lead = Math.max(0, -drone.from); // beats of it before beat 0, in the lead
                const samples = lead
                    ? renderPart([{ beat: 0, length: drone.to - drone.from, pitch: this.base + this.exercise.drone.step }], { bpm, sampleRate: sr })
                    : renderPart([{ beat: drone.from, length: drone.to - drone.from, pitch: this.base + this.exercise.drone.step }], { bpm, sampleRate: sr });
                // `fadeAfter` and `fadeOver` (beats from beat 0): the drone fades away while you sing on.
                const { fadeAfter, fadeOver } = this.exercise.drone;
                if (fadeAfter != null) fadeOut(samples, sr, (fadeAfter + lead) * this.beatSeconds, (fadeOver ?? 4) * this.beatSeconds);
                engine.setPart('ex:drone', samples, sr, { volume: 0.55, pan: 0, audible: true, offsetSeconds: -lead * this.beatSeconds, lead: lead > 0 });
            }
            this.setPartners(under, { bpm, sampleRate: sr });
            // Earlier takes of yours beneath this one (Live looping's layers), to `under`: through a speaker they play
            // until the turn, then rest, as the drone does, so the loop is heard first (the scoring audit, 2026-11-08:
            // they used to play nothing at all through a speaker).
            if (this.underTakes.length && under > 0) {
                const mixed = underMix(this.underTakes, { beatSeconds: this.beatSeconds, sampleRate: sr, seconds: under * this.beatSeconds });
                const layers = mixed.subarray(0, Math.min(mixed.length, Math.round(under * this.beatSeconds * sr))); // a loop longer than the wait stops at the turn
                if (layers.length) engine.setPart('ex:under', layers, sr, { volume: 1, pan: 0, audible: true, offsetSeconds: 0 }); // each layer's own volume is in the mix
            }
            if (this.exercise.chords && under > 0) {
                engine.setPart('ex:chords', renderBacking(this.exercise.chords, { bpm, sampleRate: sr, endBeat: under, transpose: ((this.base % 12) + 12) % 12 }), sr, { volume: 0.8, pan: 0, audible: true, offsetSeconds: 0 });
            }
            this.lit = new Set();
            this.hitAt = {};
            this.chosen = {};
            this.revealed = false;
            this.ring = null;
            this.ringPoints = [];
            this.running = true;
            this.startedAt = performance.now();
            this.only = only;
            this.matched = null;
            this.ticked = new Set();
            this.unheard = false;
            const near = new Map(); // with turns: how far off each of their notes' readings were, in cents
            if (this.turns) this.stage = only === 'sing' ? 'sing' : 'listen';
            const from = only === 'sing' ? this.laid.turnFrom * this.beatSeconds : 0;
            const until = only === 'listen' ? this.laid.guide.reduce((last, n) => Math.max(last, n.beat + n.length), 0) : end;
            this.position = from;
            const record = this.mode === 'play' && !this.withGuide && only !== 'listen'; // trying (or singing with the guide) is unscored: the live line reads the mic itself
            // Trying along through a speaker, the mic hears the guide as well: no notes light then.
            // Singing with the guide lights nothing: no combo, cheers or badges from a guided run.
            const live = this.mode !== 'listen' && only !== 'listen' && !(this.speaker && this.mode === 'try') && !this.withGuide;
            // Rhythm (`staff.count`): a count-in after the look, clicks (game mode's blips) on the audio clock before beat 0.
            const time = String(this.exercise.staff?.time ?? '4/4').split('/').map(Number);
            const beatsPerBar = time[1] === 8 ? time[0] / 3 : time[0];
            // Your turn on its own starts a breath after the tap.
            engine.play({ fromSeconds: from, bpm, record, latencyFrames: latencyNow(), leadSeconds: leadSeconds() + (only === 'sing' ? Math.max(BREATH, this.beatSeconds) : look), countInBeats: only === 'sing' ? 0 : this.countBeats, beatsPerBar });
            const cents = STRICTNESS[this.strictness] ?? STRICTNESS.relaxed;
            const firstTarget = this.shown.length - target.length;
            const counted = new Set(); // the target notes already gone by
            const tick = () => {
                const position = engine.positionSeconds();
                if (position === null) return;
                this.position = Math.max(from, position);
                this.lead = only !== 'sing' && position < 0 ? -position : 0; // the look before a reading line starts
                if (this.position >= until * this.beatSeconds) {
                    this.stop();
                    return;
                }
                // Live: the pitch heard now, and the note it lights (your turn only).
                const frame = live ? engine.inputFrame() : null;
                // A partner's call through the speaker, in your rest, is the mic hearing the call: not you.
                const inCall = this.callSpans?.some(([a, b]) => this.beatNow >= a && this.beatNow * this.beatSeconds < b * this.beatSeconds + CALL_CLEAR_AFTER);
                const reading = frame && !inCall ? trackFrame(frame, engine.sampleRate, this.liveRange) : null;
                const at = target.findIndex((n) => this.beatNow >= n.beat && this.beatNow < n.beat + n.length);
                // A whistle's dot is moved to the octave of the note now (or next): its take is folded the same way.
                const around = (at >= 0 ? target[at] : target.find((n) => n.beat >= this.beatNow) ?? target.at(-1))?.pitch;
                this.live = reading?.hz ? this.foldLive(hzToMidi(reading.hz), around) : null;
                if (this.live !== null && at >= 0) this.octave = register(this.octave ?? { evidence: [] }, this.live, { pitch: around }, this.position);
                this.showVoice(reading);
                this.voiced(reading);
                if (this.tuning) this.readRing(at >= 0 ? target[at] : null);
                if (this.turns && at >= 0 && this.live !== null && !target[at].choices) {
                    const off = (this.live - target[at].pitch) * 100;
                    near.set(at, [...(near.get(at) ?? []), off - 1200 * Math.round(off / 1200)]);
                }
                const landed = at >= 0 && this.live !== null && !this.coldTurn && !this.lightsOff && !this.lit.has(firstTarget + at) ? this.landedOn(at, cents) : null;
                if (landed !== null) {
                    this.lit = new Set([...this.lit, firstTarget + at]);
                    if (target[at].choices) this.chosen = { ...this.chosen, [firstTarget + at]: landed };
                    this.markHit(firstTarget + at);
                    this.combo++;
                    this.bestCombo = Math.max(this.bestCombo ?? 0, this.combo);
                    this.comboStep();
                }
                // A note gone by without lighting starts the combo again, quietly.
                target.forEach((n, k) => {
                    if (counted.has(k) || this.beatNow < n.beat + n.length) return;
                    counted.add(k);
                    // Ticked as it ends, by the score's own rule (the middle of what was heard of it), so a tick isn't taken back.
                    const heardOf = (near.get(k) ?? []).sort((a, b) => a - b);
                    const tick = n.choices ? this.lit.has(firstTarget + k) : heardOf.length > 4 && Math.abs(heardOf[heardOf.length >> 1]) <= cents;
                    if (this.turns && tick) this.ticked = new Set([...this.ticked, k]);
                    if (!this.lit.has(firstTarget + k)) this.combo = 0;
                });
                this.frame = requestAnimationFrame(tick);
            };
            this.frame = requestAnimationFrame(tick);
        },
        /**
         * Hear it first (sight-singing's `hearFirst`): the line played as written, once, on the audio
         * clock. The next take can't take the top score (said on its result), then it's back to cold.
         */
        async hearItFirst() {
            if (this.running || this.hearing) return;
            try {
                await unlock();
            } catch (error) {
                console.warn('Audio not ready', error);
                return;
            }
            const sr = engine.sampleRate;
            const bpm = this.exercise.tempo ?? 72;
            const target = this.laid.target;
            const from = target[0]?.beat ?? 0;
            [...engine.parts.keys()].forEach((id) => engine.removePart(id));
            engine.projectId = null;
            engine.setPart('ex:hear', renderPart(target.map((n) => ({ ...n, beat: n.beat - from })), { bpm, sampleRate: sr }), sr, { volume: 1, pan: 0, audible: true, offsetSeconds: 0 });
            this.heardFirst = true;
            this.hearing = true;
            const end = (target.at(-1).beat + target.at(-1).length - from) * (60 / bpm);
            engine.play({ fromSeconds: 0, bpm, leadSeconds: leadSeconds() });
            const watch = async () => {
                const at = engine.positionSeconds();
                if (at === null || at >= end + 0.3) {
                    this.hearing = false;
                    engine.removePart('ex:hear');
                    try {
                        await engine.stop();
                    } catch (error) {
                        console.warn('Hear it first stopped early', error);
                    }
                    return;
                }
                this.frame = requestAnimationFrame(watch);
            };
            this.frame = requestAnimationFrame(watch);
        },
        /** Sing it with the guide: the next take has the guide singing your notes too, and isn't scored. */
        singWithGuide() {
            this.start({ guided: true });
        },
        /**
         * Tune the chord in a lesson (exercise.tuning): the held note (a beat or more) against its pure
         * target in the step's chord, from the last second of your voice, as Sing's meter reads it.
         * A note's own `cents` is its target when it has one, since that's what the step scores.
         */
        readRing(note) {
            const seconds = this.position;
            this.ringPoints.push({ seconds, midi: this.live ?? 0, alpha: this.live === null ? 0 : 1 });
            while (this.ringPoints[0].seconds < seconds - 1) this.ringPoints.shift();
            const chord = note && !note.listenOnly && note.length >= RING.held ? this.chordAt(note.beat) : null;
            if (!chord) {
                this.ring = null;
                return;
            }
            const piano = Math.round(note.pitch);
            const bs = this.beatSeconds;
            const reading = ringReading(this.ringPoints, { now: seconds, note: { start: note.beat * bs, end: (note.beat + note.length) * bs, pitch: piano }, chord });
            const own = Math.round((note.pitch - piano) * 100);
            this.ring = reading && own !== 0 ? judged({ ...reading, pure: own }) : reading;
        },
        /**
         * The chord under `beat` (pitch classes): the step's `chords` (written from C, sung in the
         * learner's key), else what the partner lines and your note sing there, else the drone's note
         * as a root (so a held fifth or octave reads against it).
         */
        chordAt(beat) {
            const key = ((Math.round(this.base) % 12) + 12) % 12;
            const chords = this.exercise.chords ?? [];
            if (chords.length) {
                const c = chords.filter((ch) => ch.beat <= beat + 1e-6).at(-1);
                return c ? { root: (c.root + key) % 12, quality: c.quality, bass: c.bass == null ? null : (c.bass + key) % 12 } : null;
            }
            if (this.laid.partners?.length) {
                // The partner lines and your own note together (a barbershop seventh is yours: without it, a triad).
                const lines = [...this.laid.partners.map((p) => p.notes), this.laid.target];
                return chordAt({ parts: lines.map((notes, i) => ({ key: `line-${i}`, guide: { notes: notes.map((n) => ({ ...n, pitch: Math.round(n.pitch) })) } })) }, beat);
            }
            if (this.exercise.drone) return { root: (((Math.round(this.base) + this.exercise.drone.step) % 12) + 12) % 12, quality: 'maj', bass: null };
            return null;
        },
        /** The notes heard (or stopped): it's your turn. */
        async heardOut() {
            cancelAnimationFrame(this.frame);
            this.only = null;
            this.running = false;
            this.stage = 'ready';
            this.listened = (this.listened ?? 0) + (performance.now() - this.startedAt) / 1000; // part of the go it leads to, as it always was
            try {
                await engine.stop();
            } catch (error) {
                console.warn('The notes stopped early', error);
            }
        },
        /** Voice care's day (js/voice-day.js): the time between readings counts while a voice is heard. */
        voiced(reading) {
            const now = performance.now();
            if (reading?.hz && this.voicedAt) addSung(Math.min(0.1, (now - this.voicedAt) / 1000));
            this.voicedAt = now;
        },
        async stop() {
            if (this.only === 'listen') return this.heardOut();
            this.voicedAt = null;
            flushSung();
            cancelAnimationFrame(this.frame);
            const finished = this.mode === 'try' ? !!this.waiting?.done : this.position >= this.laid.end * this.beatSeconds - 0.6;
            if (this.mode === 'try') this.waitFoundAll = finished;
            this.running = false;
            this.revealed = true; // a cold start's notes show their names once the turn is over
            this.waiting = null;
            // For the badges: the notes found, and the longest run on pitch.
            if (this.mode !== 'listen' && this.lit.size) {
                counted('notesLit', { add: this.lit.size })
                    .then(() => counted('bestCombo', { best: this.bestCombo ?? 0 }))
                    .catch((error) => console.error('Not counted', error));
            }
            const inRow = this.bestCombo ?? 0;
            this.bestCombo = 0;
            let take = null;
            try {
                take = await engine.stop();
            } catch (error) {
                console.warn('Stopped before the recording began', error);
            }
            this.live = null;
            this.bead = this.beadAt = this.beadLine = this.trail = null;
            if (this.octave) this.octave = { ...this.octave, evidence: [], disagreeSince: null }; // the octave stays: it's yours
            const seconds = (performance.now() - this.startedAt) / 1000 + (this.listened ?? 0);
            this.listened = 0;
            const alone = this.only === 'sing'; // your turn on its own
            this.only = null;
            if (this.turns) this.stage = 'ready';
            if (this.mode !== 'listen') this.$emit('practised', seconds);
            if (this.withGuide) {
                this.withGuide = false; // sung with the guide: practice, never scored
                return;
            }
            const firstTarget = this.shown.length - this.laid.target.length;
            const sung = [...this.lit].filter((i) => i >= firstTarget).map((i) => this.chosen[i] ?? this.shown[i].pitch);
            if (this.mode !== 'play' || !take || !finished) {
                if (this.mode !== 'play' || finished) this.$emit('done', { percent: null, sung });
                return;
            }
            this.scoring = true;
            // Your turn on its own, put back where it sits in the whole run, so it's scored, drawn and heard back as it always was.
            if (alone) take = { ...take, samples: placedAt(take.samples, Math.round(this.laid.turnFrom * this.beatSeconds * take.sampleRate)) };
            try {
                const track = withoutCalls(await trackInWorker(take.samples, take.sampleRate, rangeFor(this.exercise)), this.callSpans ?? [], this.beatSeconds);
                const { notes, score, timed, target, cents, dots, own, percent, minStars, whistled, sounded } = scorePlayTake({ track, laid: this.laid, exercise: this.exercise, beatSeconds: this.beatSeconds, strictness: this.strictness, personal: this.personal, speaker: this.speaker, latencyMeasured: audio.latencyFrames != null });
                // For the result (ux-spec 5.8): the turn's notes in seconds, your pitch as dots against
                // them, the longest hold, the notes lit, and the take to listen back to.
                const chart = { target, cents, dots, hold: longestHold(dots), lit: (score.notes ?? []).filter((n) => n.level === 'lit').length, take: this.laid.partners || this.underTakes.length || this.exercise.drone ? this.together(take) : { samples: take.samples, sampleRate: take.sampleRate }, together: !!(this.laid.partners || this.underTakes.length || this.exercise.drone), from: alone ? Math.max(0, target[0].start - 0.3) : 0 };
                const vibrato = (score.notes ?? []).map((n) => n.vibrato).find(Boolean) ?? null;
                if (this.turns) {
                    this.matched = new Set((score.notes ?? []).flatMap((n, i) => (n.level === 'lit' ? [i] : [])));
                    this.stage = 'done';
                    this.unheard = score.status !== 'scored';
                    local.set(TURN_SUNG, '1');
                    this.firstGo = false;
                }
                this.weakTakes = (sounded === null ? percent === null || percent < WEAK_TAKE : !sounded) ? this.weakTakes + 1 : 0;
                // Then and now: lesson 1's first heard take, kept on this device for the course's finale.
                if (this.exercise.keep && (percent !== null || sounded)) keepFirstTake(this.exercise.keep, take).catch((error) => console.error('Then and now not kept', error));
                // Heard first: this take can't take the top score, and its result says why (no "stars": both skins).
                const heardFirst = this.heardFirst;
                this.heardFirst = false;
                // The percent itself is held under the top score, so the number and the score agree in both skins.
                const shownPercent = heardFirst && percent !== null ? Math.min(percent, HEARD_FIRST_MOST) : percent;
                this.$emit('done', { maxStars: heardFirst ? 2 : null, heardFirst, offerGuide: this.weakTakes >= 2, percent: shownPercent, heard: sounded, turnFrom: this.laid.turnFrom, word: score.word, tips: sounded !== null ? [] : own?.tip ? [own.tip, ...(score.tips ?? [])] : score.tips ?? [], insights: score.insights ?? [], tendency: score.tendency ?? null, entryMs: score.entryMs ?? null, timingPercent: score.timingPercent ?? null, comboBonus: this.bonus, inRow: courseRules.combo ? inRow : 0, sung, chart, vibrato, harmony: this.harmonyOf(track, notes), take: { samples: take.samples, sampleRate: take.sampleRate }, personal: own?.personal ?? null, line: own?.line ?? timed?.line ?? null, label: own?.label ?? timed?.label ?? null, minStars, foldSaid: sayFoldOnce(whistled) });
            } catch (error) {
                console.error('Scoring failed', error);
                this.$emit('done', { percent: null, sung });
            } finally {
                this.scoring = false;
            }
        },
    },
};

