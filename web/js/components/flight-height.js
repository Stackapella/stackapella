// The way to the note, by the plane (docs/kite-game-plan.md, "Reading the height"): held off the note, a word says which way it is.
// The picture itself shows the notes to come (flight-notes.js). Only while there's no picture (the phone took it away in mid-song, or
// can't draw it) does a slim paper strip show the flight from the side, so a singer can go on: Hillel, 2026-12-22, "i dont like the
// overlay, makes it hard to follow everything".
//
// The strip: The notes ahead are
// bars at their heights, as in Sing's Notes view, as tall as the wind's reach and as long as they're held, coming to the
// plane at its own height. The next one is outlined with the way to it; caught, it fills and gets its tick; gone by, it fades
// at once. Held off the note, a word by the plane says which way (in place of "a little high", which said what was wrong).
//
// The view calls `draw({ course, state, scene, position })` on each of its frames, `position` the audio clock's beat: nothing
// here keeps time, so a still frame is a true one and reduced motion shows the same thing. What's next, caught and gone is
// kite-game.js's (marksAt, wayTo). `scene.project(beat, midi)`, where the scene has it, puts the word at the plane.

import { tk } from '../i18n.js';
import { everyNote, marksAt, wayTo } from '../kite-game.js';

const NOW_AT = 0.2; // the plane's nose, across the strip
const PER_SECOND = 62; // px a second of song, so a quick note is still a bar
const CAUGHT = '#2c7a60'; // the world's own green for a ring flown through
const GROUND = 'rgba(247, 240, 225, 0.94)'; // the card's paper: its own ground and edge, over snow, a red sky or the night alike
const PAPER = '#f7f0e1';
const WAY_WORDS = { higher: tk('kite.height.higher'), lower: tk('kite.height.lower') };
const KEEP_SECONDS = 0.4; // a gap in the voice this short keeps the word up
const EDGE = 9; // room over the highest bar and under the lowest

/** The side view on `g`, `w` by `h` CSS px. Exported for the picture checks. */
export function drawHeight(g, w, h, { course, state, position }, { ink, accent }) {
    const low = course.low + 1.5; // half the sky kept round the notes is enough here
    const high = course.high - 1.5;
    const row = (h - 2 * EDGE) / (high - low);
    const y = (midi) => EDGE + (high - Math.max(low, Math.min(high, midi))) * row;
    const now = Math.round(w * NOW_AT);
    const beatPx = Math.max(PER_SECOND, w / 7.5) * course.secondsPerBeat;
    const x = (beat) => now + (beat - position) * beatPx;
    const barH = Math.max(9, 2 * course.tolerance * row);
    const marks = marksAt(state, course, position).flatMap((mark) => everyNote([mark.note]).map((note) => ({ ...mark, note }))).filter(({ note }) => x(note.beat) < w && x(note.beat + note.length) > 0);
    const next = marks.findLast((m) => m.kind === 'next' && m.note.beat <= position) ?? marks.find((m) => m.kind === 'next');

    g.clearRect(0, 0, w, h);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const bar = ({ note, kind, fork, alpha }) => {
        const left = x(note.beat) + 1;
        const width = Math.max(7, x(note.beat + note.length) - left - 2);
        g.globalAlpha = alpha;
        g.beginPath();
        g.roundRect(left, y(note.midi) - barH / 2, width, barH, Math.min(6, barH / 2, width / 2));
        if (kind === 'caught') {
            g.fillStyle = CAUGHT;
            g.fill();
        } else if (kind === 'next') {
            const level = Math.abs(state.y - note.midi) <= course.tolerance;
            g.fillStyle = level ? '#ffd98a' : '#fffdf7'; // in line with it: it fills with light, as the ring does
            g.fill();
            g.strokeStyle = accent;
            g.lineWidth = 2.5;
            g.stroke();
        } else if (fork) {
            g.strokeStyle = CAUGHT;
            g.lineWidth = 1.5;
            g.stroke();
        } else {
            g.fillStyle = ink;
            g.globalAlpha = alpha * 0.55; // quieter than the next, and still 3:1 on the paper
            g.fill();
        }
        g.globalAlpha = 1;
    };
    // What's gone past the plane is let go: only what's still to sing is at full strength.
    for (const [from, width, alpha] of [[now, w - now, 1], [0, now, 0.35]]) {
        g.save();
        g.beginPath();
        g.rect(from, 0, width, h);
        g.clip();
        for (const mark of marks) if (mark !== next) bar({ ...mark, alpha: mark.alpha * alpha });
        if (next) bar({ ...next, alpha });
        g.restore();
    }
    // A caught note's tick, just ahead of the plane while it's held.
    for (const { note, kind, alpha } of marks) {
        const from = Math.max(now, x(note.beat)) + 10;
        if (kind !== 'caught' || alpha < 1 || x(note.beat + note.length) - from < 12) continue;
        g.strokeStyle = PAPER;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(from, y(note.midi));
        g.lineTo(from + 3, y(note.midi) + 3);
        g.lineTo(from + 8.5, y(note.midi) - 3.5);
        g.stroke();
    }
    // The way to the next note: level from the plane until it's due, then up or down to its bar.
    const planeY = y(state.y);
    if (next) {
        const at = Math.min(w - 14, Math.max(now + 5, x(next.note.beat) + 5));
        const off = next.note.midi - state.y;
        g.strokeStyle = accent;
        g.lineWidth = 2;
        g.setLineDash([1, 5]);
        g.beginPath();
        g.moveTo(now + 4, planeY);
        g.lineTo(at, planeY);
        const up = Math.sign(off);
        const tip = y(next.note.midi) + up * (barH / 2 + 4);
        if (Math.abs(off) > course.tolerance && (planeY - tip) * up > 6) {
            g.lineTo(at, tip);
            g.stroke();
            g.setLineDash([]);
            g.lineWidth = 2.5;
            g.beginPath();
            g.moveTo(at - 5, tip + up * 5);
            g.lineTo(at, tip);
            g.lineTo(at + 5, tip + up * 5);
        }
        g.stroke();
        g.setLineDash([]);
    }
    // The plane from the side, its nose where the song is now.
    g.fillStyle = '#ffffff';
    g.strokeStyle = ink;
    g.lineWidth = 1.75;
    g.beginPath();
    g.moveTo(now + 3, planeY);
    g.lineTo(now - 21, planeY - 7);
    g.lineTo(now - 15, planeY);
    g.lineTo(now - 18, planeY + 7);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(now + 3, planeY);
    g.lineTo(now - 15, planeY);
    g.stroke();
}

export const FlightHeight = {
    props: { dress: { type: Object, required: true }, strip: { type: Boolean, default: false }, told: { type: Boolean, default: true } }, // `strip`: there's no picture to follow; `told` off: a flight watched again, where a word would help nobody
    setup: () => ({ WAY_WORDS }),
    data: () => ({ way: null, steps: 0 }),
    computed: {
        chevrons() {
            // Drawn up; a stack of them says how far.
            return Array.from({ length: this.steps }, (_, i) => `M5 ${9 + i * 6} l6 -5 l6 5`).join(' ');
        },
    },
    created() {
        this.said = null; // the note the word was last about, and when (nothing drawn from it)
    },
    methods: {
        /** One frame. `position` is the beat heard now; `scene` may not know where the plane is on the screen. */
        draw({ course, state, scene, position }) {
            if (this.$refs.strip) this.profile(this.$refs.strip, { course, state, position });
            if (!this.told) return;
            const to = wayTo(state, course, position);
            // A breathy voice drops a reading now and then: the word stays through it, on the same note and still off it.
            if (to?.way) this.said = { note: to.note, at: position };
            const kept = !to?.way && this.way && to?.note === this.said?.note && Math.abs(to.semitones) > course.tolerance && (position - this.said.at) * course.secondsPerBeat < KEEP_SECONDS;
            if (!kept) this.way = to?.way ?? null;
            if (this.way) {
                this.steps = to.steps;
                this.place(scene?.project?.(position, state.y, state.lane), scene?.notesTo?.() ?? 0);
            }
        },
        /** The flight from the side, on the strip's canvas. */
        profile(canvas, flown) {
            const w = canvas.clientWidth;
            const h = canvas.clientHeight;
            if (!w || !h) return;
            const ratio = Math.min(3, window.devicePixelRatio || 1);
            if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
                canvas.width = Math.round(w * ratio);
                canvas.height = Math.round(h * ratio);
            }
            const g = canvas.getContext('2d');
            g.setTransform(ratio, 0, 0, ratio, 0, 0);
            drawHeight(g, w, h, flown, { ink: this.dress.words, accent: this.dress.now });
        },
        /** The word on the side the note is, by the plane and clear of the notes at the left (they end at `from`); without the plane's place, the middle of the screen. */
        place(at, from = 0) {
            const side = this.way === 'higher' ? -1 : 1;
            const wide = window.innerWidth;
            const tall = window.innerHeight;
            const under = (this.$refs.strip?.getBoundingClientRect().bottom ?? 56) + 34; // never over Back or the strip, nor the words at the foot
            const half = (this.$refs.way.offsetWidth || 128) / 2;
            const x = Math.max(80, from + 8 + half, Math.min(wide - 80, (at?.x ?? 0.5) * wide));
            const y = Math.max(under, Math.min(tall - 108, (at?.y ?? 0.62) * tall + side * 58));
            this.$refs.way.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
        },
    },
    template: `
        <div class="pointer-events-none absolute inset-0" :data-flight-way="way">
            <canvas v-if="strip" ref="strip" class="absolute" role="img" :aria-label="t('kite.height.label')" style="top: max(12px, env(safe-area-inset-top)); left: max(calc(56px + max(16px, env(safe-area-inset-left))), calc(50% - 310px)); width: min(620px, calc(100vw - 68px - max(16px, env(safe-area-inset-left)) - env(safe-area-inset-right)), 84vh); height: clamp(84px, 15vh, 128px); background: ${GROUND}; border-radius: 16px; border: 1px solid rgba(59, 44, 42, 0.4); box-shadow: 0 2px 14px rgba(40, 28, 45, 0.28);" data-flight-height></canvas>
            <p aria-live="polite">
                <span v-show="way" ref="way" class="absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap px-4 text-lg font-bold" style="min-height: 44px; border-radius: 999px; background: rgba(35, 24, 38, 0.82); border: 1.5px solid rgba(255, 250, 240, 0.7);" :style="{ color: dress.hud, fontFamily: dress.font }" data-kite-hint>
                    <svg v-if="way" width="22" :height="steps * 6 + 6" :viewBox="'0 0 22 ' + (steps * 6 + 6)" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" :style="{ transform: way === 'lower' ? 'scaleY(-1)' : null }" :data-flight-steps="steps"><path :d="chevrons" /></svg>
                    <template v-if="way">{{ t(WAY_WORDS[way]) }}</template>
                </span>
            </p>
        </div>`,
};
