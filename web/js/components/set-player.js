// The one-file player that keeps going with the phone locked (docs/practice-playlist-plan.md): a set of songs rendered into
// ONE file (practice-set-render.js) that one media element plays, since the installed app refuses a new play() while
// locked (the plan's 3a), so Next and Previous are seeks, never a new src; the lock screen's controls come from Media
// Session. Shared by a choir's Practise the set (views/practice-set.js) and Practise away (views/practise-away.js); each
// says its own lock-screen line and album, and counts its own start.

import { engine } from '../audio.js';
import { t } from '../i18n.js';
import { templatePartName } from '../templates.js';
import { count } from '../usage.js';
import { clock, nextStart, partSpan, previousStart, songAt } from '../practice-set.js';
import { Segmented } from './controls.js';
import { Icon } from './icon.js';

const ACTIONS = ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto', 'seekbackward', 'seekforward'];
const SKIP_SECONDS = 10;
// Repeat my part's loop: a moment before the part's first note (to come in), and its last note let ring.
const REPEAT_LEAD = 1;
const REPEAT_TAIL = 0.5;

export const SetPlayer = {
    components: { Icon, Segmented },
    props: {
        songs: { type: Array, required: true }, // { templateId, title, template, partKey, seconds, beatZero, ai }
        url: { type: String, required: true }, // the made file's object URL
        starts: { type: Array, required: true },
        total: { type: Number, required: true },
        startAt: { type: Number, default: 0 }, // where to open (the song they were on, when the sound changed)
        kind: { type: String, default: 'louder' },
        album: { type: String, default: '' }, // the lock screen's third line
        lockArtist: { type: Function, default: null }, // (song, partName) => the lock screen's second line
        playCount: { type: String, default: 'set_play' }, // counted once a set, at its first play
        repeatCount: { type: String, default: 'set_repeat' },
        list: { type: Boolean, default: true }, // the set's songs under the player; off where the page keeps its own list (Play it locked)
    },
    emits: ['kind', 'index'],
    data: () => ({ at: 0, playing: false, started: false, paused: false, repeat: null }),
    setup: () => ({ clock }),
    computed: {
        index() {
            return songAt(this.starts, this.at);
        },
        current() {
            return this.songs[this.index] ?? null;
        },
        songSeconds() {
            return this.current?.seconds ?? 0;
        },
        songAtSeconds() {
            return Math.max(0, Math.min(this.songSeconds, this.at - (this.starts[this.index] ?? 0)));
        },
        /** Repeat my part's stretch in the set (seconds in the one file) for the song repeating, or null. */
        repeatSpan() {
            const song = this.songs[this.repeat];
            const span = song?.partKey ? partSpan(song.template, song.partKey, song.beatZero ?? 0) : null;
            if (!span) return null;
            const start = this.starts[this.repeat] ?? 0;
            return [Math.max(start, start + span[0] - REPEAT_LEAD), Math.min(start + song.seconds, start + span[1] + REPEAT_TAIL)];
        },
        soundOptions() {
            return [
                { value: 'louder', label: t('practiceSet.sound.louder') },
                { value: 'without', label: t('practiceSet.sound.without') },
            ];
        },
    },
    watch: {
        index(i) {
            this.$emit('index', i);
            this.showOnLockScreen();
        },
    },
    async mounted() {
        const audio = this.$refs.audio;
        audio.src = this.url;
        this.at = this.startAt;
        if (this.at) audio.currentTime = this.at;
        this.showOnLockScreen();
    },
    beforeUnmount() {
        this.$refs.audio?.pause();
        this.clearLockScreen();
        this.giveSoundBack();
    },
    methods: {
        t,
        partName(song) {
            const part = song.template.parts.find((p) => p.key === song.partKey);
            return part ? templatePartName(part) : null;
        },
        toggle() {
            if (this.playing) this.pause();
            else this.play();
        },
        /** Play, from a tap or the lock screen (both gestures). After a pause the same file is loaded again where it was:
         *  the installed app's paused audio session drops its output, so a bare play() moves the clock in silence (3a). */
        play() {
            const audio = this.$refs.audio;
            if (!audio || !this.url) return;
            if (engine.playing) engine.stop(); // the app's own player, if a song was playing elsewhere
            this.takeSound();
            if (audio.ended) this.at = 0;
            if (this.paused) {
                const at = this.at;
                audio.src = `${this.url}#t=${at.toFixed(2)}`;
                audio.addEventListener('loadedmetadata', () => {
                    if (Math.abs(audio.currentTime - at) > 0.5) audio.currentTime = at;
                }, { once: true });
            } else if (audio.ended) audio.currentTime = 0;
            audio.play().catch((error) => {
                console.warn('The set did not start', error);
                // Refused (a locked phone may): Play is there to press again, and loads the file again.
                this.playing = !audio.paused;
                this.paused = audio.paused;
                this.showPosition();
            });
            if (!this.started) count(this.playCount);
            this.started = true;
        },
        pause() {
            this.$refs.audio?.pause();
        },
        /** The phone's sound for this one file while the set is open: its session is 'playback' (it goes on when locked), and
         *  the app's own audio clock rests, so the two never share it. What was there is kept, for giveSoundBack. */
        takeSound() {
            try {
                if ('audioSession' in navigator) {
                    this.sessionBefore ??= navigator.audioSession.type;
                    navigator.audioSession.type = 'playback';
                }
            } catch (error) {
                console.warn('audioSession.type could not be set', error);
            }
            if (engine.ctx?.state === 'running') {
                this.rested = true;
                engine.ctx.suspend().catch((error) => console.warn('The audio clock did not rest', error));
            }
        },
        /** Closed: the session as the app had it (recording needs its own, and the engine sets it only once), the engine's
         *  lock screen words and Pause, and its clock going again. */
        giveSoundBack() {
            try {
                if ('audioSession' in navigator) navigator.audioSession.type = this.sessionBefore ?? 'auto';
            } catch (error) {
                console.warn('audioSession.type could not be put back', error);
            }
            if (engine.listening) engine.setUpMediaSession();
            if (this.rested) engine.ctx?.resume().catch((error) => console.warn('The audio clock did not start again', error));
        },
        seek(seconds) {
            const audio = this.$refs.audio;
            if (!audio) return;
            this.at = Math.max(0, Math.min(this.total, seconds));
            audio.currentTime = this.at;
            this.showPosition();
        },
        /** Repeat my part: round this song's stretch of their part, until a second tap (or another song). Checked on the
         *  element's own time (timeupdate): one file, so no sample accuracy is needed, and nothing is timed by a timer. */
        toggleRepeat() {
            if (this.repeat !== null) {
                this.repeat = null;
                return;
            }
            this.repeat = this.index;
            count(this.repeatCount);
            const span = this.repeatSpan;
            if (span && (this.at < span[0] || this.at >= span[1])) this.seek(span[0]);
            if (!this.playing) this.play();
        },
        next() {
            this.repeat = null;
            const to = nextStart(this.starts, this.at);
            if (to !== null) this.seek(to);
        },
        previous() {
            this.repeat = null;
            this.seek(previousStart(this.starts, this.at));
        },
        jumpTo(i) {
            this.repeat = null;
            this.seek(this.starts[i] ?? 0);
            if (!this.playing) this.play();
        },
        onTime() {
            this.at = this.$refs.audio?.currentTime ?? 0;
            const span = this.repeatSpan;
            if (span && (this.at >= span[1] || this.at < span[0] - 0.25)) this.seek(span[0]);
        },
        onPlay() {
            this.playing = true;
            this.paused = false;
            this.showPosition();
        },
        onPause() {
            this.playing = false;
            this.paused = !this.$refs.audio?.ended;
            this.showPosition();
        },
        onEnded() {
            this.playing = false;
            this.paused = false;
        },
        /** The lock screen and headphones: the song, your part and the set's line, and every control (Media Session). */
        showOnLockScreen() {
            const session = navigator.mediaSession;
            const song = this.current;
            if (!session || !song) return;
            try {
                const part = this.partName(song);
                session.metadata = new MediaMetadata({
                    title: song.title,
                    artist: this.lockArtist ? this.lockArtist(song, part) : part ?? '',
                    album: this.album,
                    artwork: [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
                });
                const handlers = {
                    play: () => this.play(),
                    pause: () => this.pause(),
                    previoustrack: () => this.previous(),
                    nexttrack: () => this.next(),
                    // The lock screen's bar is this song's: its times are the song's own.
                    seekto: (details) => this.seek((this.starts[this.index] ?? 0) + (details.seekTime ?? 0)),
                    seekbackward: (details) => this.seek(this.at - (details.seekOffset || SKIP_SECONDS)),
                    seekforward: (details) => this.seek(this.at + (details.seekOffset || SKIP_SECONDS)),
                };
                for (const action of ACTIONS) {
                    try {
                        session.setActionHandler(action, handlers[action]);
                    } catch (error) {
                        console.warn('A lock screen control is not supported here', action, error);
                    }
                }
                this.showPosition();
            } catch (error) {
                console.warn('The lock screen could not show the set', error);
            }
        },
        showPosition() {
            const session = navigator.mediaSession;
            if (!session) return;
            try {
                session.playbackState = this.playing ? 'playing' : 'paused';
                if (this.songSeconds) session.setPositionState?.({ duration: this.songSeconds, playbackRate: 1, position: this.songAtSeconds });
            } catch (error) {
                console.warn('The lock screen position could not be set', error);
            }
        },
        clearLockScreen() {
            const session = navigator.mediaSession;
            if (!session) return;
            try {
                session.metadata = null;
                session.playbackState = 'none';
                for (const action of ACTIONS) session.setActionHandler(action, null);
            } catch (error) {
                console.warn('The lock screen could not be cleared', error);
            }
        },
    },
    template: `
        <div class="space-y-6" data-set-player-wrap>
            <!-- One element plays the whole set. -->
            <audio ref="audio" preload="auto" class="hidden" data-set-audio @timeupdate="onTime" @seeked="onTime" @play="onPlay" @pause="onPause" @ended="onEnded"></audio>
            <div v-if="current" class="card flex flex-col gap-[18px] p-5" data-set-player>
                <div class="min-w-0">
                    <p class="t-hint">{{ t('practiceSet.songOf', { n: index + 1, total: songs.length }) }}</p>
                    <h2 class="flex flex-wrap items-center gap-2 text-[22px] font-semibold leading-tight text-cream" translate="no" data-set-now>{{ current.title }}<span v-if="current.ai" class="chip" translate="yes">{{ t('practiceSet.ai') }}</span></h2>
                    <p class="text-muted" data-set-part-now>{{ partName(current) ? t('groups.yourPart', { part: partName(current) }) : t('practiceSet.allParts') }}</p>
                </div>
                <div class="flex flex-col gap-2">
                    <div class="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true" data-set-progress>
                        <div class="h-full rounded-full bg-accent" :style="{ width: songSeconds ? Math.min(100, (songAtSeconds / songSeconds) * 100) + '%' : '0%' }"></div>
                    </div>
                    <div class="flex justify-between text-[13px] text-subtle tabular-nums"><span>{{ clock(songAtSeconds) }}</span><span>{{ clock(songSeconds) }}</span></div>
                </div>
                <div class="flex items-center justify-center gap-5">
                    <button type="button" class="grid size-12 place-items-center rounded-full bg-raised text-cream transition hover:brightness-110" data-set-previous @click="previous">
                        <Icon name="rewind" :size="20" /><span class="sr-only">{{ t('practiceSet.previous') }}</span>
                    </button>
                    <button type="button" class="grid size-[64px] place-items-center rounded-full bg-cream text-ink transition hover:brightness-110" data-set-play @click="toggle">
                        <Icon :name="playing ? 'pause' : 'play'" :size="24" /><span class="sr-only">{{ playing ? t('practiceSet.pause') : t('practiceSet.play') }}</span>
                    </button>
                    <button type="button" class="grid size-12 place-items-center rounded-full bg-raised text-cream transition hover:brightness-110 disabled:opacity-40" :disabled="index >= songs.length - 1" data-set-next @click="next">
                        <Icon name="skip" :size="20" /><span class="sr-only">{{ t('practiceSet.next') }}</span>
                    </button>
                </div>
                <!-- Repeat my part (only where the song has a part of theirs): a second tap goes back to the whole set. -->
                <div v-if="current.partKey" class="flex flex-col items-center gap-2">
                    <button type="button" class="btn-secondary min-h-11 justify-center gap-2" :class="repeat === index ? 'border-cream bg-cream text-ink hover:bg-cream' : ''" :aria-pressed="repeat === index ? 'true' : 'false'" data-set-repeat @click="toggleRepeat"><Icon name="repeat" :size="18" />{{ t('practiceSet.repeat') }}</button>
                    <p v-if="repeat === index" class="t-hint text-center" role="status" data-set-repeat-on>{{ t('practiceSet.repeatOn') }}</p>
                </div>
                <Segmented :model-value="kind" :options="soundOptions" :label="t('practiceSet.sound.label')" full class="[&_.seg-option]:min-h-11" data-set-sound @update:model-value="(k) => k !== kind && $emit('kind', k)" />
            </div>

            <section v-if="list" class="space-y-3" aria-labelledby="set-songs">
                <h2 id="set-songs" class="t-section">{{ t('practiceSet.songs') }}</h2>
                <ol class="card divide-y divide-line overflow-hidden p-0">
                    <li v-for="(song, i) in songs" :key="song.templateId">
                        <button type="button" class="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start hover:bg-raised/60" :class="i === index ? 'bg-raised' : ''" :aria-current="i === index ? 'true' : null" :data-set-song="song.templateId" @click="jumpTo(i)">
                            <span class="w-5 shrink-0 text-sm text-subtle tabular-nums">{{ i + 1 }}</span>
                            <span class="min-w-0 flex-1"><span class="block truncate font-semibold text-cream" translate="no">{{ song.title }}</span><span class="block text-sm text-muted">{{ partName(song) ?? t('practiceSet.allParts') }}</span></span>
                            <span class="shrink-0 text-sm text-subtle tabular-nums">{{ clock(song.seconds) }}</span>
                        </button>
                    </li>
                </ol>
            </section>
        </div>`,
};
