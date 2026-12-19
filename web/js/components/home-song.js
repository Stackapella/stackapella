// Home's lead while Your first song is under way (docs/first-song-plan.md): its card (components/song-end.js SongCard), over the
// plan, with the one way on: the next part. Read again as the songs on this device change (a sign-in brings the account's).

import { livePlans } from '../rehearsal-plan.js';
import { navigate } from '../router.js';
import { readSongThread, songLeads, songThread } from '../song-thread.js';
import { learning } from '../stores/learning.js';
import { projects } from '../stores/projects.js';
import { count } from '../usage.js';
import { t } from '../i18n.js';

const SONG = 'Amazing Grace'; // i18n-ignore: the song's name, the same in every language

export const HomeSong = {
    props: { quiet: Boolean }, // something else is Home's one primary (a director's choir, what they came for)
    setup: () => ({ SONG, songThread, songLeads }),
    template: `
        <component :is="songThread.Card" v-if="songThread.song" :sung="songThread.song.sung" :song="songThread.song.title ?? SONG" v-bind="songThread.song.parts ? { parts: songThread.song.parts.map((p) => ({ ...p, color: paint(p.color) })), next: songThread.song.next, came: songThread.song.came ?? null } : {}" :quiet="quiet" @sing="sing" />
        <div v-else-if="songLeads()" class="skeleton min-h-[25.25rem] rounded-stage md:min-h-[21rem]" aria-hidden="true" data-song-card-skel data-loading></div>
        <!-- part1's arm b (docs/part1-test-plan.md): Home's Pick the day line, under the card for the part they came for, guests too. -->
        <p v-if="planAsk" class="mt-4 px-1 text-sm text-muted md:mt-2" data-came-for-plan>{{ t('rehearse.leadAsk', { part: planAsk.name }) }} <button type="button" class="link tap-44 text-start" data-came-for-pick @click="pickDay">{{ t('rehearse.leadPick') }}</button> {{ t('rehearse.leadThen') }}</p>`,
    watch: {
        songs: {
            immediate: true,
            handler: readSongThread,
        },
        'songThread.song': {
            immediate: true,
            handler(song) {
                if (!song || this.shown) return;
                this.shown = true;
                count('ys_next_shown:home');
            },
        },
    },
    computed: {
        songs: () => projects.all.map((p) => `${p.id}:${p.recordedCount}`).join(),
        /** The part they came for, its rehearsal not planned yet: { song, part, name } (the name mid-sentence), else null. */
        planAsk() {
            const song = songThread.song;
            if (!song?.came || song.came.picked) return null;
            if (livePlans(learning.progress?.rehearsals ?? []).some((p) => p.songId === song.id && p.partKey === song.came.part)) return null;
            const name = song.parts?.find((p) => p.key === song.came.part)?.name?.toLocaleLowerCase();
            return name ? { song: song.id, part: song.came.part, name } : null;
        },
    },
    methods: {
        t,
        /** When do you sing it? Ready by rehearsal's date (counted as Home's own Pick the day is: rr_home_pick). */
        pickDay() {
            count('rr_home_pick');
            navigate(`/rehearse/${encodeURIComponent(this.planAsk.song)}/${encodeURIComponent(this.planAsk.part)}`);
        },
        /** The next part: the song they arrived at in Sing, over the parts they've sung; else its lesson. With no note found yet, the lesson that finds it, so the song isn't set in a key that isn't theirs. */
        sing(part) {
            count('ys_next_tap:home');
            const { project } = songThread.song;
            if (project) return navigate(`/p/${encodeURIComponent(project)}/sing?part=${encodeURIComponent(part)}&phrase=0&next=1`);
            const finds = learning.progress.home === null ? learning.course?.units[0]?.lessons.find((l) => l.findsHome) : null;
            navigate(part === 'held' && finds ? `/learn/${finds.id}` : `/learn/first-song-${part}`);
        },
    },
};
