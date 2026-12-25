// Today's board (docs/one-look-ux.md, section 3): the day's song part, the same for everyone (js/daily-pick.js has the pick, taking it
// and its counts), and its leaderboard, in a sheet opened from Home's line for today's song. (The server
// still sends the week's cup, for older apps; it isn't shown: Hillel, 2026-12-24.) Loaded when it's opened.

import { formatNumber, t } from '../i18n.js';
import { loadTemplate, templatePartName } from '../templates.js';
import { BOARD_FEW, takeChallenge } from '../daily-pick.js';
import { count } from '../usage.js';
import { Modal } from '../components/ui.js';
import { boardName, byInitials } from '../components/initials.js';

/** Days, hours or minutes until the challenge ends, as words. */
export function endsIn(endsAt, now = Date.now()) {
    const minutes = Math.max(0, Math.round((Date.parse(endsAt) - now) / 60000));
    if (minutes >= 48 * 60) return t('game.daily.endsDays', { days: Math.floor(minutes / (24 * 60)) });
    return minutes >= 60 ? t('game.daily.endsHours', { hours: formatNumber(Math.floor(minutes / 60)) }) : t('game.daily.endsMinutes', { minutes: formatNumber(minutes) });
}

/**
 * The day's board and Sing it, in a sheet. Until the board has a few names, the sheet is the song, the part and Sing it.
 */
export const DailySheet = {
    components: { Modal },
    props: { challenge: { type: Object, required: true } },
    emits: ['close'],
    data: () => ({ board: null, song: null, starting: false, failed: false }),
    setup: () => ({ boardName, byInitials, endsIn }),
    template: `
        <Modal :title="t('home.today.board')" @close="$emit('close')">
            <div class="space-y-4" data-game-daily-sheet>
                <p v-if="song" class="font-semibold text-cream"><span translate="no">{{ song.title }}</span> · <span translate="no">{{ partName }}</span></p>
                <p v-else class="font-semibold text-muted" aria-hidden="true">···</p>
                <p class="text-sm text-muted">{{ endsIn(challenge.endsAt) }}</p>
                <ol v-if="crowded" class="space-y-1" :aria-label="t('game.daily.board')" data-daily-board>
                    <li v-for="e in board.entries" :key="e.id ?? e.rank" class="flex items-center gap-3 rounded-xl px-2 py-1.5" :class="e.you ? 'bg-accent/10' : ''">
                        <span class="w-6 text-end tabular-nums text-muted">{{ e.rank }}</span>
                        <span class="min-w-0 flex-1 truncate text-cream" translate="no" :data-initials="byInitials(e) ? '' : null">{{ boardName(e) }}</span>
                        <span class="tabular-nums font-semibold text-cream">{{ e.score }}</span>
                    </li>
                </ol>
                <p v-if="failed" class="text-sm text-bad" role="alert">{{ t('game.daily.failed') }}</p>
                <button type="button" class="btn-primary w-full" :disabled="starting || !song" data-daily-take @click="take">{{ t('game.daily.sing') }}</button>
            </div>
        </Modal>`,
    computed: {
        /** The day's board has a few names to show. */
        crowded() {
            return (this.board?.entries?.length ?? 0) >= BOARD_FEW;
        },
        partName() {
            const part = this.song?.parts.find((p) => p.key === this.challenge.partKey);
            return part ? templatePartName(part) : '';
        },
    },
    async created() {
        count('daily_viewed');
        this.board = this.challenge;
        try {
            this.song = await loadTemplate(this.challenge.templateId);
        } catch (error) {
            console.warn('The challenge song did not load', error);
            this.failed = true;
        }
    },
    methods: {
        /** Starts the song on the day's part (your copy of it, if you have one); a take of it then goes on the day's board too. */
        async take() {
            this.starting = true;
            try {
                await takeChallenge(this.challenge, this.song);
            } catch (error) {
                console.warn('The challenge could not start', error);
                this.failed = true;
                this.starting = false;
            }
        },
    },
};
