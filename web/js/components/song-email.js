// "Email me when my next part is ready", under a take of the song someone arrived at (docs/first-song-plan.md; views/sing.js):
// the same three emails as the first song's. Each take also says how far they've got, which only counts once they've asked.

import { api } from '../api.js';
import { toast } from './ui.js';
import { t } from '../i18n.js';

export const SongEmail = {
    props: {
        song: { type: String, required: true }, // the library song's id
        sung: { type: Number, required: true }, // how many of its parts are theirs
        next: { type: String, default: null }, // the next part's key; null once every part is sung
    },
    data: () => ({ state: null }), // 'offer', 'on' or null
    template: `
        <button v-if="state === 'offer'" type="button" class="link tap-44 self-start text-start text-sm" data-song-email @click="ask">{{ t('yourSong.email.offer') }}</button>
        <p v-else-if="state === 'on'" class="text-sm" role="status" data-song-email-on>{{ t('yourSong.email.on') }}</p>`,
    async mounted() {
        try {
            await api.account.partEmail.sung(this.where());
            if (!this.next) return;
            const { on, song, left } = (await api.account.partEmail.show()).data;
            this.state = on && song === this.song ? 'on' : left > 0 ? 'offer' : null;
        } catch (error) {
            console.info('The next part\'s email was not offered', error?.code ?? error);
        }
    },
    methods: {
        where() {
            return { song: this.song, sung: this.sung, next: this.next };
        },
        async ask() {
            try {
                await api.account.partEmail.ask(this.where());
                this.state = 'on';
            } catch (error) {
                console.info('The next part\'s email was not turned on', error?.code ?? error);
                toast(t('common.didntWork'), { tone: 'error' });
            }
        },
    },
};
