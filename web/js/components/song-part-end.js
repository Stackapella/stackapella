// The end of a part of Your first song (docs/first-song-plan.md, days 2 to 4): components/song-end.js's screen with what's
// kept on this device, and what they have so far, played. The held note alone is heard inside the song, as on day 1; two or
// three parts sound together; all four come in one at a time, the line four times round. The lesson view shows it once the part's own lesson is over, sung or skipped.

import { markRaw } from 'vue';
import { api } from '../api.js';
import { t } from '../i18n.js';
import { account } from '../stores/account.js';
import { nextLesson } from '../course.js';
import { findLesson, learning } from '../stores/learning.js';
import { engine, hush, unlock } from '../audio.js';
import { navigate } from '../router.js';
import { lessonMinutes } from '../lesson-sums.js';
import { lineMix, loadLine } from '../song-line.js';
import { LINE_SECONDS, PARTS, yourSong, yourTakes } from '../your-song.js';
import { count } from '../usage.js';
import { voiceFits } from '../voice-clips.js';
import { Icon } from './icon.js';
import { SongEnd } from './song-end.js';
import { PathOffer, pathOfferAtSongEnd } from './one-path.js';
import { VoiceClips } from './voice-clips.js';
import { toast } from './ui.js';

const SONG = 'Amazing Grace'; // i18n-ignore: the song's name, the same in every language
const LIBRARY = '/t/amazing-grace';
const DONE = 'stackapella-course.song-done'; // our host, once all four parts are theirs (docs/human-voice-plan.md)
const LEAD_SECONDS = 0.05;

/** What sounds when: each time round the line, the parts heard in it. All four come in one at a time; fewer, all at once. Pure. */
export const roundsOf = (parts) => (parts.length === PARTS.length ? parts.map((_, i) => parts.slice(0, i + 1)) : [parts]);

export const SongPartEnd = {
    components: { Icon, PathOffer, SongEnd, VoiceClips },
    props: {
        just: { type: String, default: null }, // the part sung just now, or null (skipped)
        kept: { type: Promise, default: null }, // its take on the way to being kept: what's theirs is read after it
    },
    data: () => ({ sharing: null, opening: false, song: null, read: false, email: null, playing: false, sounding: null, heard: false, pathKept: false }),
    setup: () => ({ account, DONE, SONG, voiceFits }),
    template: `
        <SongEnd v-if="song" ref="end" :sung="song.sung" :song="SONG" :just="song.sung.includes(just) ? just : null" :guest="!account.me" :next="lesson" :playing="playing" :sounding="sounding" :heard="heard" :email="email" @email="askEmail" @hear="hear" @sing="sing" @next="onward" @keep="onward" @whole="whole" @back="back"><VoiceClips v-if="voiceFits(DONE, song.sung)" :slots="[DONE]" :hold="playing" @play="stop" @gone="$refs.end?.focus()" /><template #share><button type="button" class="btn-secondary" :disabled="opening" data-song-share @click="share"><Icon name="share" :size="18" /> {{ t('share.title') }}</button></template><template v-if="pathOffered" #path><PathOffer /></template></SongEnd>
        <section v-else-if="read" class="flex flex-col items-center gap-6 py-10 text-center" data-song-none>
            <h1 ref="none" tabindex="-1" class="t-title text-cream outline-none">{{ t('yourSong.ahead.held') }}</h1>
            <button type="button" class="btn-primary" @click="back">{{ t('common.done') }}</button>
        </section>
        <component :is="sharing.Sheet" v-if="sharing" :title="SONG" :parts="sharing.parts" @close="shared" />`,
    computed: {
        next: () => (learning.course ? nextLesson(learning.course.units, learning.progress) : null),
        /** All four sung past week one: One path's offer under the end (js/one-path.js), once, as Home would make it. */
        // Kept once shown, so its answer (Plan started) stays after Start makes a plan.
        pathOffered: (vm) => vm.pathKept || pathOfferAtSongEnd(vm.song?.sung.length ?? 0),
        /** The next lesson of the course, as the end names it; null once there's none. */
        lesson(vm) {
            const id = vm.next?.lesson.id;
            return id ? { number: (findLesson(id)?.index ?? 0) + 1, title: vm.next.lesson.title, minutes: lessonMinutes(vm.next.lesson) } : null;
        },
    },
    async created() {
        try {
            await this.kept;
            this.song = await yourSong();
        } catch (error) {
            console.error('Your first song could not be read', error);
        }
        this.read = true;
        if (this.song?.next && account.me) count('ys_next_shown:end'); // a guest's end offers the account instead
        if (this.song?.next && account.me?.emailVerified) this.readEmail();
        this.$nextTick(() => (this.song ? this.$refs.end?.focus() : this.$refs.none?.focus({ preventScroll: true })));
        // The part that finished the song (docs/one-look-ux.md, section 3): confetti, once, and never for a skip.
        if (this.just && this.song?.sung.length === PARTS.length && this.song.sung.includes(this.just)) import('../celebrate.js').then((m) => !this.gone && m.celebrate(3), (error) => console.info('No celebration', error?.message ?? error));
    },
    watch: {
        pathOffered(on) {
            if (on) this.pathKept = true;
        },
    },
    unmounted() {
        this.gone = true;
        this.shared();
        this.stop();
    },
    methods: {
        /** What they have, or stop it. Scheduled on the audio clock, as every sound; a frame only reads where it is. */
        async hear() {
            if (this.playing) return this.stop();
            hush(); // our host, still speaking
            this.playing = true;
            const run = (this.run = {});
            try {
                const [takes] = await Promise.all([yourTakes(), unlock()]);
                if (this.run !== run || this.gone) return; // stopped, or left, meanwhile
                if (!takes.length) return this.stop();
                const song = await this.inSong(takes);
                if (this.run !== run || this.gone) return;
                const rounds = roundsOf(song ?? takes);
                const seconds = song ? song[0].samples.length / song[0].sampleRate : LINE_SECONDS;
                const at = engine.ctx.currentTime + LEAD_SECONDS;
                this.sources = rounds.flatMap((parts, i) => parts.map((take) => this.sound(take, parts.length, at + i * seconds)));
                const follow = () => {
                    if (this.run !== run) return;
                    const round = Math.floor((engine.ctx.currentTime - at) / seconds);
                    if (round >= rounds.length) {
                        this.heard ||= takes.length === PARTS.length;
                        return this.stop();
                    }
                    const now = rounds.length > 1 ? rounds[Math.max(0, round)].map((take) => take.part) : null;
                    if (now?.length !== this.sounding?.length) this.sounding = now;
                    this.frame = requestAnimationFrame(follow);
                };
                follow();
            } catch (error) {
                console.error('Your parts did not play', error);
                this.stop();
            }
        },
        /** The held note alone, as one sound with the practice voices around it ("Hear yourself in it"); null with more parts. */
        async inSong(takes) {
            if (takes.length !== 1 || takes[0].part !== 'held') return null;
            const mix = lineMix(await loadLine(), this.song.home, engine.sampleRate, { mine: { held: takes[0] } });
            return [{ part: 'held', ...mix }];
        },
        /** One take at `when`, its level by how many sound with it, so four together are no louder than full. */
        sound({ samples, sampleRate }, voices, when) {
            const source = engine.ctx.createBufferSource();
            const gain = engine.ctx.createGain();
            gain.gain.value = 1 / Math.sqrt(voices);
            source.buffer = engine.toBuffer(samples, sampleRate);
            source.connect(gain).connect(engine.playBus);
            source.start(when);
            return source;
        },
        stop() {
            this.run = null;
            cancelAnimationFrame(this.frame);
            for (const source of this.sources ?? []) source.stop();
            this.sources = [];
            this.playing = false;
            this.sounding = null;
        },
        /** Email me when my next part is ready: offered while there's one left to send, or already on. */
        async readEmail() {
            try {
                const { on, left } = (await api.account.partEmail.show()).data;
                this.email = on ? 'on' : left > 0 ? 'offer' : null;
            } catch (error) {
                console.info('The next part\'s email was not read', error?.message ?? error);
            }
        },
        async askEmail() {
            try {
                await api.account.partEmail.ask({ song: 'first', sung: this.song.sung.length, next: null });
                this.email = 'on';
            } catch (error) {
                console.warn('The next part\'s email was not asked for', error);
                toast(t('common.didntWork'), { tone: 'error' });
            }
        },
        sing(part) {
            count('ys_next_tap:end');
            navigate(`/learn/first-song-${part}`);
        },
        /** The next lesson: a guest's is the account ask, which keeps their parts. */
        onward() {
            navigate(this.next ? `/learn/${this.next.lesson.id}` : '/learn');
        },
        /** Share all four: the song's own share sheet (components/share.js), which sends the song that's open. */
        async share() {
            this.stop();
            this.opening = true;
            try {
                const [{ ShareSheet }, { closeSession, openSession, session }] = await Promise.all([import('./share.js'), import('../stores/session.js'), unlock()]);
                await openSession(this.song.song);
                if (this.gone) return closeSession();
                this.sharing = markRaw({ Sheet: ShareSheet, close: closeSession, parts: session.parts.filter((p) => p.frames > 0).map(({ id, name, color }) => ({ id, name, color })) });
                count('ys_share');
            } catch (error) {
                console.error('The song could not be shared', error);
                toast(t('common.didntWork'), { tone: 'error' });
            } finally {
                this.opening = false;
            }
        },
        shared() {
            this.sharing?.close();
            this.sharing = null;
        },
        whole() {
            navigate(LIBRARY);
        },
        back() {
            navigate('/learn');
        },
    },
};
