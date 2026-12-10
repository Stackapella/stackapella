// Home's lead while Your first song is under way (docs/first-song-plan.md): its card (components/song-end.js SongCard), over the
// plan, with the one way on: the next part. Read again as the songs on this device change (a sign-in brings the account's).

import { navigate } from '../router.js';
import { readSongThread, songLeads, songThread } from '../song-thread.js';
import { learning } from '../stores/learning.js';
import { projects } from '../stores/projects.js';
import { count } from '../usage.js';

const SONG = 'Amazing Grace'; // i18n-ignore: the song's name, the same in every language

export const HomeSong = {
    props: { quiet: Boolean }, // something else is Home's one primary (a director's choir, what they came for)
    setup: () => ({ SONG, songThread, songLeads }),
    template: `
        <component :is="songThread.Card" v-if="songThread.song" :sung="songThread.song.sung" :song="songThread.song.title ?? SONG" v-bind="songThread.song.parts ? { parts: songThread.song.parts.map((p) => ({ ...p, color: paint(p.color) })), next: songThread.song.next } : {}" :quiet="quiet" @sing="sing" />
        <div v-else-if="songLeads()" class="skeleton min-h-[25.25rem] rounded-stage md:min-h-[21rem]" aria-hidden="true" data-song-card-skel data-loading></div>`,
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
    },
    methods: {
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
