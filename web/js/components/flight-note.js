// The first moment of a flight of Fly the Song: hum one note, then wait for the count (js/flight-found.js; views/kite.js). Few words, read by a child: the hum
// is spelled as it sounds, and fills as the note is held. Before any of it is, the letters light in turn, pale, as if it hummed to them: a child who can't read sees
// what to do. A screen reader hears the same, once each.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { formatNumber, t } from '../i18n.js';

const [INK, SUNG] = ['#3a2b28', '#5a3ec8']; // as css/input.css has them: the hum fills with the violet a sung word does
const HUM = 'mmmmmm'; // i18n-ignore: a hum, the same in every language

export const FlightNote = {
    // `found`: null while the note is asked for, then { note: whether one was heard, on: they're still singing, starts: 'lower' or 'higher' when the song can't start on it }. `held`: how much of it is held, 0 to 1. `count`: the bar's beats.
    props: { found: { type: Object, default: null }, held: { type: Number, default: 0 }, tip: { type: String, default: null }, friend: Boolean, count: { type: Number, default: 4 }, calm: Boolean },
    setup(props) {
        const hint = computed(() => (props.tip === 'long' ? t('kite.tone.long') : props.tip === 'close' ? t('kite.tone.close') : props.friend ? t('kite.tone.any') : t('kite.tone.low')));
        const ask = computed(() => (props.friend ? t('kite.tone.one') : t('kite.tone.ask'))); // a friend's flight has its own key: the note only finds them a part
        const starts = computed(() => (props.found?.starts === 'lower' ? t('kite.tone.lower') : props.found?.starts === 'higher' ? t('kite.tone.higher') : null));
        const wait = computed(() => t('kite.tone.wait', { count: Array.from({ length: props.count }, (_, i) => formatNumber(i + 1)).join(', ') }));
        const got = computed(() => !!props.found?.note && !props.found.on);
        // Said once: it doesn't change as they stop singing, which only the card shows. A change is read out again, over the count.
        const said = computed(() => (props.found ? [props.found.note && t('kite.tone.found'), starts.value, t('kite.tone.after', { count: props.count })] : [ask.value, hint.value]).filter(Boolean).join(' '));
        const letters = ref([]);
        let breath = [];
        const still = () => { breath.forEach((a) => a.cancel()); breath = []; };
        const asks = computed(() => !props.calm && !props.found && props.held === 0);
        function breathe() {
            still();
            if (!asks.value) return;
            const rest = { color: INK, opacity: 0.35, transform: 'none' };
            const lit = { color: SUNG, opacity: 0.75, transform: 'translateY(-2px)' };
            // One hum from end to end, held for a moment, then let go: 3 seconds, a breath's own pace.
            breath = letters.value.map((el, i) => el.animate([{ ...rest, offset: 0 }, { ...rest, offset: 0.06 * i }, { ...lit, offset: 0.06 * i + 0.12 }, { ...lit, offset: 0.6 }, { ...rest, offset: 0.82 }, { ...rest, offset: 1 }], { duration: 3000, delay: 700, iterations: Infinity, easing: 'ease-in-out' }));
        }
        onMounted(breathe);
        watch(asks, breathe, { flush: 'post' });
        onBeforeUnmount(still);
        return { t, HUM, INK, SUNG, ask, starts, hint, wait, got, said, letters, asks };
    },
    template: `
        <div>
            <p class="sr-only" role="status" data-kite-note-said>{{ said }}</p>
            <div class="fly-sheet fly-hum" aria-hidden="true">
                <template v-if="!found">
                    <p class="fly-title">{{ ask }}</p>
                    <p class="fly-title fly-hum-shown" translate="no" data-kite-hum-shown :data-kite-breathes="asks || null"><span v-for="(m, i) in HUM" :key="i" ref="letters" class="inline-block" :style="{ color: held * HUM.length > i ? SUNG : INK, opacity: held * HUM.length > i ? 1 : 0.35, transition: calm ? 'none' : 'opacity 0.15s, color 0.15s' }">{{ m }}</span></p>
                    <p v-if="hint" class="fly-text" :data-kite-tip="tip">{{ hint }}</p>
                </template>
                <template v-else>
                    <p v-if="got" class="fly-title" data-kite-found>{{ t('kite.tone.found') }}</p>
                    <p v-if="starts" class="fly-text" data-kite-starts>{{ starts }}</p>
                    <p :class="got ? 'fly-text' : 'fly-title'" data-kite-wait>{{ wait }}</p>
                </template>
            </div>
        </div>`,
};
