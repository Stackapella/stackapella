// The Note lane's drawing (components/sing/lane.js), with no Vue and nothing the public pages can't
// load: the app's Sing lane and the landing's embedded lane (js/embed/lane.js) both draw with it, so
// every improvement shows in both. Give it a canvas, set what to draw (`set`, the Lane's props), and
// draw; a theme change wants readTokens(). Drawn from `position` (seconds), which the caller reads
// off the AudioContext clock: nothing here keeps time.

import { paintInk, token } from './colors.js';
import { camera, frameFor, moodFor, phraseFrame, stepCamera, viewOf, CAMERA } from './camera.js';
import { GEM } from './gem-spec.js';
import { beam, contrast, gemBar, gemFit, gemTick, gemWords, mixColor, shades, sparkles, stage, tickRoom, vignette, whenWordsReady } from './glass.js';
import { sungEnd } from './scoring.js';

const NOW_AT = 0.28; // the now line's place across the lane
const KEYS = 34; // the keyboard's width
const EDGE = 22; // room at the top and bottom for the chords and the other parts' names
const BLACK = new Set([1, 3, 6, 8, 10]);
const HIT_SECONDS = GEM.hit.flashMs / 1000; // a hit's flash and sparkles
// The envelopes (docs/glass-spec.md 4), all from the audio clock: the next note's glow ramp, the ring's onset and
// release, the settle, the hit's pop.
const ONSET = GEM.motion.onsetMs / 1000;
const RELEASE = GEM.motion.releaseMs / 1000;
const SETTLE = GEM.motion.settleMs / 1000;
const POP = GEM.hit.popMs / 1000;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const between = (low, value, high) => Math.max(low, Math.min(high, value));
const easeOut = (t) => 1 - (1 - t) ** 3;
// cubic-bezier(.2,.8,.2,1) and (.16,1,.3,1), near enough on a canvas: a quick start, a long soft end.
const onsetCurve = (t) => 1 - (1 - t) ** 4;
const settleCurve = (t) => 1 - (1 - t) ** 5;
const HEAD_EASE = 0.1; // seconds: how fast your voice's dot follows its size
const UNHEARD = 2; // seconds of your own notes gone by with no voice heard before the empty ring
const HEAD_LATE = 0.6; // seconds: the longest a reading can lag the song (Bluetooth) and still be your voice now
/**
 * Your voice's dot, its outer radius in px: by the bar's height (`barH`, so by the lane's rows) and how loud you sing
 * (`level`, 0 to 1). Hillel, 2026-12-08: "larger/more visible at all volumes while still growing while the singer is louder".
 */
export const dotRadius = (barH, level = 0) => quietRadius(barH) * (1 + 0.4 * clamp01(level));
const CAME_IN = 0.4; // seconds of silence before a voice counts as coming in
const SMALL_BAR = 18; // px: under this the bars are a small lane's (the strip over the words)
const glows = new Map(); // the glows drawn so far
const DITHER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]; // an ordered dither, 4 by 4
/** A drawing made once and kept, by its key: `size` square, drawn by `make(g)`. */
function keptDrawing(key, size, make) {
    if (!glows.has(key)) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        make(canvas.getContext('2d'));
        if (glows.size > 48) glows.clear();
        glows.set(key, canvas);
    }
    return glows.get(key);
}
/** A soft round light in `colour`: full in the middle, gone at its edge. */
const softGlow = (colour) => keptDrawing(colour, 128, (g) => {
    g.fillStyle = colour;
    g.fillRect(0, 0, 128, 128);
    const soft = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of [[0, 1], [0.4, 1], [0.65, 0.45], [0.85, 0.12], [1, 0]]) soft.addColorStop(at, `rgba(0,0,0,${alpha})`);
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = soft;
    g.fillRect(0, 0, 128, 128);
});
/** Game mode's: pixels in `colour`, thinning out to `n` of them from the middle. A canvas pixel each. */
const pixelGlow = (colour, n) => keptDrawing(`${colour}|${n}`, 2 * n + 1, (g) => {
    g.fillStyle = colour;
    for (let j = -n; j <= n; j++) {
        for (let i = -n; i <= n; i++) {
            const t = clamp01((Math.hypot(i, j) - 4) / (n - 4));
            if (0.8 * (1 - t) ** 1.2 > (DITHER[j & 3][i & 3] + 0.5) / 16) g.fillRect(i + n, j + n, 1, 1);
        }
    }
});
// Sing's own lane is paper (Hillel's learning screens, 2026-12-24): a note held in tune turns gold, and your voice is one red
// line that ends in a dot on the now line. The paper plane is the game's alone (Hillel, 2026-12-25).
const GOLD = '#e9a93b';
const GOLD_EDGE = '#b97a14';
const PAPER_INK = '#3a2b28'; // words on gold, in any theme
const TRAIL = { light: '#dd4027', dark: '#ff7a5c' };
const DOT_RIM = '#fffcf5'; // round the voice's dot, in any theme, so it shows on every color
/** A note as a strip of paper: its colour, and a darker edge along the foot. */
function paperBar(g, x, y, w, h, color, edge) {
    if (w <= 0) return;
    const r = Math.min(8, h / 3, w / 2);
    g.fillStyle = edge;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h - Math.max(2, h * 0.09), r);
    g.fill();
}
const quietRadius = (barH) => between(11, 6 + 0.23 * barH, 16);
const stillMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
/** `color` (a hex, #rgb or #rrggbb, as a theme token or a part colour reads) at `alpha`, as rgba; anything else as it is. */
const withAlpha = (color, alpha) => {
    let hex = String(color ?? '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.replace(/./g, (c) => c + c);
    if (!/^[0-9a-f]{6}$/i.test(hex)) return color;
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

/** What a lane draws, and its defaults (the Lane's props). */
export const LANE_DEFAULTS = {
    notes: [], // yours: { beat, length, pitch }
    words: [], // your syllables: { beat, text }
    others: [], // [{ name, color, notes, above }]
    transpose: 0,
    beatSeconds: 0.75,
    position: 0, // seconds
    color: '#4ccfb0',
    state: 'listen', // listen, turn or recording: the now line's colour
    noteName: () => '', // MIDI to a name ('' for none)
    gemNames: true, // the note's name on its gem beside the word (a song part page: words only, the keyboard names them)
    keyboard: true,
    chords: null, // [{ seconds, name }] while the chords play
    loop: null, // { startSeconds, endSeconds }
    voice: [], // your voice: [{ seconds, midi, level, alpha }]
    lit: new Set(), // the beats of the notes you hit
    hits: new Map(), // beat: [[fromSeconds, toSeconds]] where you were in tune
    listening: false, // your turn, with the mic open: a voice not heard for UNHEARD seconds of notes leaves an empty ring where its dot would be
    tolerance: 35, // cents either side: the in-tune band (bars are at least this tall)
    hint: null, // 'higher' or 'lower', shown with an arrow at the head
    hintText: '', // the hint in words, as a chip beside the head
    secondsShown: 6, // the lane's width, in seconds (the zoom across)
    trail: null, // your voice's ribbon and dot, if not in your colour (the landing: white, so it reads over gold gems)
    nowOnly: false, // only the note now in your colour, the others grey (the AI choir's take)
    nowLine: null, // the now line's colour, drawn at half strength, if not by `state`
    trailGlow: null, // the dot's glow, if not the trail's colour
    ghost: [], // your best take's pitch line, faint, to race (game mode's ghost): [{ seconds, midi|null }]
    // Hillel's Notes view (2026-11-23), Sing's lane only (the landing and song pages keep their look): a flat ground with the
    // black keys' rows banded and the note now's row tinted, a wider keyboard naming its white keys, bar lines numbered
    // (barLines: [{ beat, number }], theory.js's), the now line a plain 2 px line 200 px in on a wide lane with a fade behind it. The gems
    // stay glass (docs/glass-spec.md).
    flat: false,
    barLines: [],
};

/** A colour a canvas can use: a CSS variable (var(--x)) read from the page, else as it is. */
function canvasColor(value) {
    const m = /^var\((--[\w-]+)\)$/.exec(String(value ?? '').trim());
    return m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || '#ffffff' : value;
}

/** A breath mark (a comma, as on a score) centred at (cx, cy): the Sing lane's, and the studio's part view's. */
export function breathComma(g, cx, cy, size, colour) {
    g.fillStyle = colour;
    g.strokeStyle = colour;
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(cx, cy, size * 0.28, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = Math.max(1.5, size * 0.18);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx + size * 0.24, cy + size * 0.05);
    g.quadraticCurveTo(cx + size * 0.2, cy + size * 0.55, cx - size * 0.22, cy + size * 0.8);
    g.stroke();
    g.globalAlpha = 1;
}

export class LanePainter {
    /** `canvas` to draw on; `host`, an element whose data-head says whether your voice's dot is live (for the flows). */
    constructor(canvas, host = null) {
        this.canvas = canvas;
        this.host = host;
        Object.assign(this, LANE_DEFAULTS);
        this.cam = camera();
        this.hitAt = new Map(); // beat: the audio position (seconds) the note was hit at
        this.inTuneFor = 0;
        this.drawnAt = 0;
        this.colours = new Map(); // colours worked out once (kept)
        this.liveFrom = null; // when the voice heard now began
        this.goneAt = null; // and when the one before it ended
        this.cameInAt = null; // when this one came in after a silence, or null
        this.readTokens();
        whenWordsReady(() => this.draw());
    }

    /** What to draw (any of LANE_DEFAULTS' keys); the notes' timing is worked out again when they change. */
    set(props) {
        const notesChanged = ['notes', 'beatSeconds', 'transpose', 'words'].some((k) => k in props && props[k] !== this[k]);
        if ('lit' in props && props.lit !== this.lit) {
            // A note just hit: its flash, pop and sparkles start here, on the audio clock.
            const at = props.position ?? this.position;
            for (const beat of props.lit) if (!this.lit?.has(beat)) this.hitAt.set(beat, at);
        }
        Object.assign(this, props);
        if (notesChanged || !this.timed) this.retime();
        return this;
    }

    /** Your notes in seconds and sounding pitch (for the camera), the widest frame, the phrases and the words by beat. */
    retime() {
        this.timed = this.notes.map((n) => ({ start: n.beat * this.beatSeconds, end: (n.beat + n.length) * this.beatSeconds, pitch: n.pitch + this.transpose }));
        const pitches = this.timed.map((n) => n.pitch);
        this.maxSpan = pitches.length ? Math.max(CAMERA.minSpan, Math.max(...pitches) - Math.min(...pitches) + 2 * CAMERA.pad) : CAMERA.minSpan;
        const phrases = [];
        for (const n of this.timed) {
            const last = phrases.at(-1);
            if (last && n.start - last[1] < this.beatSeconds - 1e-6) last[1] = n.end;
            else phrases.push([n.start, n.end]);
        }
        this.phrases = phrases;
        this.wordAt = new Map(this.words.map((w) => [Math.round(w.beat * 1000), w.text.replace(/-$/, '')]));
    }

    /** The theme's colours for the canvas (a theme change reads them again). */
    readTokens() {
        this.ink = token('ink', '#15110e');
        this.panel = token('panel', '#1e1915');
        this.line = token('line', '#2e2721');
        this.cream = token('cream', '#f4eee6');
        this.muted = token('muted', '#a39a90');
        this.faint = token('faint', '#757678');
        this.record = token('record', '#f0654a');
        this.accent = token('accent', '#b3a5ff');
        this.light = (document.documentElement.dataset.theme ?? '').endsWith('-light');
        this.arcYellow = getComputedStyle(document.documentElement).getPropertyValue('--arc-yellow').trim() || '#ffd84a';
    }

    /** The flat ground (Hillel's Notes view): the black keys' rows banded, the note now's row tinted, faint row lines, and
     * the bars, each line numbered at its top. */
    flatGround(g, { rows, mid, rowH, left, width, nowNote, x, seconds }) {
        const band = this.light ? 'rgba(96,70,48,0.055)' : 'rgba(0,0,0,0.22)';
        const rule = this.light ? 'rgba(96,70,48,0.13)' : 'rgba(255,255,255,0.05)';
        const now = nowNote ? nowNote.pitch + this.transpose : null;
        for (const p of rows) {
            const top = mid(p) - rowH / 2;
            if (p === now) {
                g.fillStyle = withAlpha(this.color, this.light ? 0.12 : 0.18);
                g.fillRect(left, top, width - left, rowH);
            } else if (BLACK.has(((p % 12) + 12) % 12)) {
                g.fillStyle = band;
                g.fillRect(left, top, width - left, rowH);
            }
            g.fillStyle = rule;
            g.fillRect(left, top + rowH - 1, width - left, 1);
        }
        const tall = this.canvas.clientHeight - 2 * EDGE;
        g.font = '700 13.5px Figtree, system-ui, sans-serif';
        g.textBaseline = 'top';
        this.barLines.forEach(({ beat, number }, i) => {
            const bx = x(seconds(beat));
            const following = this.barLines[i + 1];
            const half = following ? (bx + x(seconds(following.beat))) / 2 : -1;
            if (half > left && half < width) {
                g.fillStyle = this.light ? 'rgba(96,70,48,0.13)' : 'rgba(255,255,255,0.05)';
                g.fillRect(Math.round(half), EDGE, 1, tall);
            }
            if (bx < left || bx > width) return;
            g.fillStyle = this.light ? 'rgba(58,43,40,0.34)' : 'rgba(255,255,255,0.2)';
            g.fillRect(Math.round(bx), EDGE, 1, tall);
            g.fillStyle = this.cream;
            g.fillText(String(number), Math.round(bx) + 6, EDGE + 6);
        });
        // The strips along the top and the foot, where the other parts are named.
        g.fillStyle = band;
        g.fillRect(0, 0, width, EDGE);
        g.fillRect(0, EDGE + tall, width, EDGE);
    }

    /** The flat keyboard: a column of its own, black keys darker, each white key named (C stronger), the note now lit in a
     * glass key (docs/glass-spec.md: the keyboard's marked key). */
    flatKeys(g, { rows, mid, rowH, keysW, inner, nowNote, ink }) {
        g.save();
        g.beginPath();
        g.rect(0, EDGE, keysW, inner);
        g.clip();
        g.fillStyle = this.panel;
        g.fillRect(0, EDGE, keysW, inner);
        g.textBaseline = 'middle';
        g.textAlign = 'right';
        for (const p of rows) {
            const pc = ((p % 12) + 12) % 12;
            const black = BLACK.has(pc);
            const lit = nowNote && nowNote.pitch + this.transpose === p;
            const top = mid(p) - rowH / 2;
            if (lit) {
                g.fillStyle = this.color;
                const tall = Math.min(rowH - 2, 28);
                g.beginPath();
                g.roundRect(4, mid(p) - tall / 2, keysW - 9, tall, Math.min(8, tall / 3));
                g.fill();
            }
            if ((!black || lit) && rowH >= 11) {
                g.fillStyle = lit ? ink : pc === 0 ? this.cream : this.muted;
                g.font = `${lit || pc === 0 ? 800 : 600} ${Math.min(13.5, rowH * 0.65)}px Figtree, system-ui, sans-serif`;
                g.textAlign = 'center';
                g.fillText(this.noteName(p) || '', keysW / 2 - 0.5, Math.round(mid(p)) + 0.5);
            }
        }
        g.fillStyle = this.line;
        g.fillRect(keysW - 1, EDGE, 1, inner);
        g.restore();
    }

    /** A note's height, by the row's: at least the in-tune band. */
    barHeight(rowH) {
        return Math.max(rowH * (2 * this.tolerance) / 100, Math.min(34, Math.max(14, rowH * 1.25)));
    }

    /** Stops any frame still to come (the lane is going). */
    destroy() {
        cancelAnimationFrame(this.again);
    }

    /**
     * Seconds since your voice was last heard, by the song's clock. A reading is placed where you sang it, which the
     * headphones' delay (Bluetooth: up to 0.3 s) puts behind the song, so it's the reading's coming that says you're
     * singing, never how far back it was placed.
     */
    voiceAge() {
        const last = this.voice.at(-1);
        if (!last) return Infinity;
        if (last.seconds !== this.heardPoint) {
            const on = this.heardPoint !== undefined && last.seconds > this.heardPoint && this.position - last.seconds < HEAD_LATE;
            this.heardAt = on ? this.position : last.seconds;
            this.heardPoint = last.seconds;
        }
        const age = this.position - this.heardAt;
        return age < -0.05 ? Infinity : age; // the song went back (a loop, a seek): that reading isn't now
    }

    /** The camera's frame now: framing the notes ahead and your voice, eased; a phrase at a time with reduced motion. */
    frame(dt, nowNote) {
        const still = stillMotion();
        const last = this.voice.at(-1);
        const live = last && this.voiceAge() < 0.15 ? last.midi : null;
        if (nowNote && live !== null && Math.abs(live - (nowNote.pitch + this.transpose)) * 100 <= this.tolerance) this.inTuneFor += dt;
        else this.inTuneFor = 0;
        const options = { voice: live, maxSpan: this.maxSpan };
        let target = still ? phraseFrame(this.timed, this.position, this.phrases, options) : frameFor(this.timed, this.position, options);
        if (target && !still) target = { ...target, span: Math.min(this.maxSpan * CAMERA.phraseOut, Math.max(CAMERA.minSpan * CAMERA.lockIn, target.span * moodFor(this.timed, this.position, { inTuneFor: this.inTuneFor }))) };
        this.cam = stepCamera(this.cam, target ?? (this.cam.centre === null ? { centre: 60, span: CAMERA.minSpan } : null), dt, { still });
        return viewOf(this.cam);
    }
    draw() {
        const canvas = this.canvas;
        if (!canvas) return;
        const ratio = window.devicePixelRatio || 1;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) return;
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
        }
        const clock = performance.now();
        const dt = this.drawnAt ? Math.min(1, (clock - this.drawnAt) / 1000) : 1;
        this.drawnAt = clock;
        const still = stillMotion();
        const g = canvas.getContext('2d');
        g.direction = 'ltr'; // time runs left to right on any page; a right-to-left page would right-align every label
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        g.clearRect(0, 0, width, height);
        const seconds = (beat) => beat * this.beatSeconds;
        const nowNote = this.notes.find((n) => this.position >= seconds(n.beat) && this.position < seconds(n.beat + n.length));
        const { low, high } = this.frame(dt, nowNote);
        const keysW = this.flat ? 56 : KEYS;
        const left = this.keyboard ? keysW : 0;
        const inner = height - 2 * EDGE;
        const rowH = inner / (high - low);
        // A pitch's centre line (MIDI may be fractional): the camera's frame across the lane's height.
        const mid = (pitch) => EDGE + (high - pitch) * rowH;
        const pps = (width - left) / this.secondsShown;
        const nowX = this.flat && width - left > 560 ? left + 200 : left + (width - left) * NOW_AT;
        const x = (s) => nowX + (s - this.position) * pps;
        const rows = [];
        for (let p = Math.ceil(low - 0.5); p <= Math.floor(high + 0.5); p++) rows.push(p);

        if (this.flat) this.flatGround(g, { rows, mid, rowH, left, width, nowNote, x, seconds });
        // The stage: faint semitone lines (a C stronger), a floor glow and drifting specks.
        else stage(g, { left, top: EDGE, width, bottom: height - EDGE, lines: rows.map((p) => ({ y: mid(p) + rowH / 2, strong: ((p % 12) + 12) % 12 === 0 })), accent: this.accent, light: this.light, drift: this.position * pps, still });
        // A looped phrase, tinted.
        if (this.loop) {
            g.fillStyle = `${this.color}1a`;
            g.fillRect(Math.max(left, x(this.loop.startSeconds)), EDGE, x(this.loop.endSeconds) - Math.max(left, x(this.loop.startSeconds)), inner);
        }
        g.save();
        g.beginPath();
        g.rect(left, EDGE, width - left, inner);
        g.clip();
        const game = document.documentElement.dataset.skin === 'game';
        const barH = this.barHeight(rowH);
        const head = this.headNow({ x, mid, nowX, barH, top: EDGE, bottom: height - EDGE, dt, still });
        if (head && this.flat) Object.assign(head, { x: nowX, r: 0.62 * head.r, y: between(EDGE + 0.62 * head.r + 4, head.y, height - EDGE - 0.62 * head.r - 4) }); // the line's end, on the now line itself; a voice out of view waits whole at the lanes' edge
        // Game mode's ghost: under the gems, so it never covers a note to come.
        this.drawGhost(g, { x, mid, left, width });
        // The other parts: ghosts (a dashed outline) at their real pitches, 0.7 of a bar tall.
        for (const other of this.others) {
            for (const n of other.notes) {
                const pitch = n.pitch + this.transpose;
                if (pitch < low - 1 || pitch > high + 1) continue; // out of the lane: its name at the edge says where it is
                const gh = barH * GEM.ghost.height;
                gemBar(g, x(seconds(n.beat)), mid(pitch) - gh / 2, seconds(n.length) * pps - 3, gh, other.color, { state: 'ghost', light: this.light });
            }
        }
        if (head && this.flat) this.drawTuned(g, head);
        else if (head) this.drawGlow(g, head, { small: barH < SMALL_BAR, game, still });
        // Your notes as glass gems (docs/glass-spec.md 1): upcoming the full recipe; the next one's glow comes up over its
        // last moment; the note now glows with the ring round it (the theme's text colour between two knockouts in the
        // lane's ground; game mode's yellow, no soft glow); a hit pops and flashes and keeps its tick; a past note not
        // hit settles to its colour at 40% (listening isn't failing). Every envelope from the audio position.
        const ring = game ? this.arcYellow : this.cream;
        const ink = shades(this.color, { light: this.light }).ink;
        const next = this.notes.find((n) => seconds(n.beat) > this.position);
        const lead = Math.min(GEM.motion.nextS, this.beatSeconds);
        const drawn = [];
        this.notes.forEach((n, index) => {
            const from = x(seconds(n.beat));
            const w = seconds(n.length) * pps - 3;
            if (from > width || from + w < left) return;
            const pitch = n.pitch + this.transpose;
            const top = mid(pitch) - barH / 2;
            const start = seconds(n.beat);
            const end = seconds(n.beat + n.length);
            const lit = this.lit.has(n.beat);
            const isNow = n === nowNote;
            const into = this.position - start;
            const after = this.position - end;
            const hitAge = this.hitAt.has(n.beat) ? this.position - this.hitAt.get(n.beat) : Infinity;
            const fresh = !still && hitAge >= 0 && hitAge < HIT_SECONDS;
            let glow = 0;
            let ringT = 0;
            if (isNow) {
                const on = still ? 1 : onsetCurve(clamp01(into / ONSET));
                ringT = on;
                glow = GEM.level.next + (GEM.level.now - GEM.level.next) * on;
            } else if (after >= 0 && after < RELEASE && !still) {
                ringT = 1 - easeOut(clamp01(after / RELEASE));
                glow = GEM.level.now * ringT;
            } else if (n === next && start - this.position < lead) {
                const t = still ? 1 : 1 - (start - this.position) / lead;
                glow = GEM.level.next * t * t;
            }
            if (fresh) glow = Math.max(glow, isNow ? GEM.level.hit - (GEM.level.hit - GEM.level.now) * easeOut(hitAge / HIT_SECONDS) : GEM.level.hit * (1 - easeOut(hitAge / HIT_SECONDS)));
            const pop = fresh && hitAge < POP ? 1 + (GEM.hit.pop - 1) * Math.sin(Math.PI * hitAge / POP) : 1;
            const settle = lit || after < 0 ? 0 : still ? 1 : settleCurve(clamp01(after / SETTLE));
            const color = !this.nowOnly || isNow ? this.color : after < 0 ? this.faint : this.kept('past', () => mixColor(this.faint, this.ink, 0.4));
            drawn.push({ n, index, color, from, w, top, pitch, isNow, lit, settle, fresh, hitAge, ringT, sheen: !lit && after < 0,
                options: { glow, pop, settle, ring: ringT > 0 ? { color: ring, surf: this.ink, t: ringT } : null, surf: this.ink, light: this.light, game } });
        });
        // A ringed gem (the note now, or one letting go) on top of its neighbours.
        for (const d of [...drawn.filter((d) => !d.ringT), ...drawn.filter((d) => d.ringT)]) {
            const { n, from, w, top, sheen } = d;
            if (this.flat) {
                this.paperNote(g, d, { x, barH });
                continue;
            }
            gemBar(g, from, top, w, barH, d.color, d.options);
            if (sheen) {
                // Where you were in tune, a light sheen over it, filling as you sing.
                for (const [a, b] of this.hits.get(n.beat) ?? []) {
                    const sx = Math.max(from, x(a));
                    const sw = Math.min(from + w, x(b)) - sx;
                    if (sw <= 0) continue;
                    g.save();
                    g.beginPath();
                    g.rect(sx, top, sw, barH);
                    g.clip();
                    g.fillStyle = this.light ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.32)';
                    this.bar(g, from, top, w, barH);
                    g.restore();
                }
            }
        }
        if (this.flat) this.drawVoiceLine(g, { x, mid, left, head });
        else this.drawTrail(g, { x, mid, barH });
        // The words after every gem (and your voice's ribbon), so a word above one is never under the next; then a hit's tick, inside at the
        // gem's end, or just above it when the word fills the gem (the word never moves for a hit).
        for (const d of drawn) {
            const { n, index, color, from, w, top, pitch, lit, settle, fresh, hitAge, ringT } = d;
            const ink = shades(color, { light: this.light }).ink;
            if (fresh) sparkles(g, from + w / 2, mid(pitch), hitAge, color, { seed: index });
            const following = this.notes[index + 1];
            if (this.flat) {
                this.paperWords(g, d, { barH, nowX, nextX: following ? x(seconds(following.beat)) : width, width });
                continue;
            }
            const fit = gemWords(g, {
                x: from, y: top, w, h: barH,
                word: this.wordAt.get(Math.round(n.beat * 1000)) ?? '',
                name: this.gemNames ? this.noteName(pitch) : '',
                ink: settle >= 0.5 ? this.cream : ink,
                above: settle > 0 ? this.muted : this.cream,
                nextX: following ? x(seconds(following.beat)) : width,
                bounds: { top: EDGE, right: width },
                reserve: lit ? tickRoom(barH) : 0,
                ringed: ringT > 0,
                quietName: this.flat,
            });
            if (lit && w > 18) gemTick(g, from, top, w, barH, ink, { outside: fit.where === 'in' && fit.end > from + w - tickRoom(barH), color: this.cream, ringed: ringT > 0 });
        }
        // A breath mark (a comma, as on a score) where you breathe before a new line: the last half
        // beat of the note before it, which scoring forgives (js/scoring.js sungEnd).
        this.notes.forEach((n, index) => {
            const end = sungEnd(this.notes, index);
            if (end >= n.beat + n.length - 1e-6) return;
            const bx = x(seconds(end));
            if (bx < left || bx > width) return;
            this.breathMark(g, bx, mid(n.pitch + this.transpose) - barH / 2 - 10, Math.max(8, Math.min(11, barH * 0.4)));
        });
        g.restore();
        const nowColour = this.nowLine ? canvasColor(this.nowLine) : this.state === 'recording' ? this.record : this.state === 'turn' && !this.flat ? this.color : this.cream;
        if (this.flat) {
            g.globalAlpha = this.nowLine ? 0.5 : 1;
            g.fillStyle = nowColour;
            g.fillRect(Math.round(nowX) - 1, EDGE / 2, 2, inner + EDGE / 2);
            g.beginPath();
            g.arc(Math.round(nowX), EDGE / 2, 6.5, 0, 2 * Math.PI);
            g.fill();
            g.globalAlpha = 1;
        } else {
            vignette(g, { left, top: EDGE, width, bottom: height - EDGE, light: this.light });
            // The now line: a glowing beam.
            g.globalAlpha = this.nowLine ? 0.5 : 1;
            beam(g, nowX, EDGE, height - EDGE, nowColour, { light: this.light });
            g.globalAlpha = 1;
        }
        // Your voice's dot over the now line, which would cut it in two.
        g.save();
        g.beginPath();
        g.rect(left, 0, width - left, height);
        g.clip();
        this.drawUnheard(g, { mid, nowX, nowNote, barH, dt, still });
        if (this.flat) this.drawVoiceDot(g, head, { mid, nowPitch: nowNote, barH });
        else this.drawHead(g, head, { x, mid, nowPitch: nowNote, seconds, barH });
        g.restore();
        // The chords along the top, and the other parts' names at the edges.
        g.textBaseline = 'alphabetic';
        g.font = '600 12px system-ui, sans-serif';
        g.fillStyle = this.muted;
        for (const chord of this.chords ?? []) {
            const cx = x(chord.seconds);
            if (cx >= left && cx < width - 20) g.fillText(chord.name, cx + 3, EDGE / 2 + 4);
        }
        if (this.flat) this.edgeNames(g, { left, height, nowX });
        else for (const other of this.others) {
            g.fillText(`${other.above ? '▲' : '▼'} ${other.name}`, left + 6, other.above ? (this.chords?.length ? EDGE + 12 : EDGE / 2 + 4) : height - EDGE / 2 + 4);
        }
        // The keyboard down the side, the note now lit.
        if (this.keyboard && this.flat) this.flatKeys(g, { rows, mid, rowH, keysW, inner, nowNote, ink });
        else if (this.keyboard) {
            g.save();
            g.beginPath();
            g.rect(0, EDGE, KEYS, inner);
            g.clip();
            g.textBaseline = 'middle';
            for (const p of rows) {
                const black = BLACK.has(((p % 12) + 12) % 12);
                const lit = nowNote && nowNote.pitch + this.transpose === p;
                const top = mid(p) - rowH / 2;
                if (lit) gemBar(g, 2, top + 1, KEYS - 6, rowH - 2, this.color, { light: this.light });
                else {
                    g.fillStyle = black ? this.ink : this.line;
                    g.fillRect(2, top + 1, black ? KEYS * 0.6 : KEYS - 6, rowH - 2);
                }
                if ((((p % 12) + 12) % 12 === 0 || lit) && rowH >= 11) {
                    g.fillStyle = lit ? ink : this.muted;
                    // A long name (Spanish Sol4, Sol♭4) shrinks to fit inside the key's gem (x 2 to KEYS - 4) rather than being cut off.
                    const name = this.noteName(p) || '';
                    let size = Math.min(11, rowH * 0.6);
                    g.font = `700 ${size}px system-ui, sans-serif`;
                    const room = KEYS - 6 - 5;
                    const wide = g.measureText(name).width;
                    if (wide > room) {
                        size = Math.max(7, Math.floor(size * (room / wide) * 10) / 10);
                        g.font = `700 ${size}px system-ui, sans-serif`;
                    }
                    g.fillText(name, 5, Math.round(mid(p)) + 0.5);
                }
            }
            g.restore();
        }
        // Something still moving (a hit's sparkles, the camera settling, the next note breathing) while paused: draw again.
        const moving = !still && Math.abs(this.cam.vc) + Math.abs(this.cam.vs) > 0.05;
        cancelAnimationFrame(this.again);
        if (moving) this.again = requestAnimationFrame(() => this.draw());
    }
    /** A paper note: gold once held in tune (the part of it you've held so far, while it's sung), its colour pale once gone by unsung; the note now in a gold ring. */
    paperNote(g, { n, color, from, w, top, isNow, lit, settle, ringT }, { x, barH }) {
        const edge = this.kept(`edge${color}`, () => mixColor(color, '#000000', 0.28));
        if (ringT > 0) {
            // The ring breathes: a second and a half in and out, still for someone who asked for less motion.
            const breath = stillMotion() ? 0.5 : 0.5 - 0.5 * Math.cos((performance.now() / 1500) * 2 * Math.PI);
            for (const [out, colour, alpha] of [[7 + 5 * breath, GOLD, 0.3 - 0.12 * breath], [4.5, GOLD, 1], [2, this.light ? '#fffcf5' : this.ink, 1]]) {
                g.globalAlpha = ringT * alpha;
                g.fillStyle = colour;
                g.beginPath();
                g.roundRect(from - out, top - out, w + 2 * out, barH + 2 * out, Math.min(8, barH / 3) + out);
                g.fill();
            }
            g.globalAlpha = 1;
        }
        if (lit && !isNow) {
            paperBar(g, from, top, w, barH, GOLD, GOLD_EDGE);
            return;
        }
        g.globalAlpha = 1 - 0.55 * settle;
        paperBar(g, from, top, w, barH, color, edge);
        g.globalAlpha = 1;
        if (!isNow) return;
        for (const [a, b] of this.hits.get(n.beat) ?? []) {
            const sx = Math.max(from, x(a));
            const sw = Math.min(from + w, x(b)) - sx;
            if (sw <= 0) continue;
            g.save();
            g.beginPath();
            g.rect(sx, top, sw, barH);
            g.clip();
            paperBar(g, from, top, w, barH, GOLD, GOLD_EDGE);
            g.restore();
        }
    }

    /** A paper note's word and name, ahead of the now line: as a note is sung its word keeps to the right of your voice's dot, and goes when there's no room left for it. */
    paperWords(g, { n, color, from, w, top, pitch, isNow, lit, settle, ringT }, { barH, nowX, nextX, width }) {
        if (lit && !isNow) {
            if (w <= 18) return;
            // On a round of the note's own gold, so your red line never runs through the tick.
            const size = tickRoom(barH) - 4;
            g.fillStyle = GOLD;
            g.beginPath();
            g.roundRect(Math.max(from + 2, from + w - size - 6), top + barH / 2 - size / 2 - 2, Math.min(w - 4, size + 4), size + 3, 6);
            g.fill();
            gemTick(g, from, top, w, barH, PAPER_INK);
            return;
        }
        if (settle > 0) return;
        const words = { y: top, h: barH, word: this.wordAt.get(Math.round(n.beat * 1000)) ?? '', name: this.gemNames ? this.noteName(pitch) : '', nextX, bounds: { top: EDGE, right: width }, quietName: true };
        const kept = isNow ? Math.max(from, Math.min(nowX + 10, from + w)) : from;
        if (kept > from && gemFit(g, { ...words, x: from, w }).where === 'in') {
            const ahead = { ...words, x: kept, w: from + w - kept };
            if (gemFit(g, ahead).where === 'in') gemWords(g, { ...ahead, ink: shades(color, { light: this.light }).ink, above: this.cream });
            return;
        }
        gemWords(g, { ...words, x: from, w, ink: shades(color, { light: this.light }).ink, above: this.cream, ringed: ringT > 0 });
    }

    /** In tune: a soft gold light round your voice's dot, behind the notes. */
    drawTuned(g, { x, y, r, alpha }) {
        const on = clamp01(this.inTuneFor / 0.2);
        if (!on) return;
        const size = r + 34;
        g.globalAlpha = 0.6 * alpha * on;
        g.drawImage(softGlow(GOLD), x - size, y - size, 2 * size, 2 * size);
        g.globalAlpha = 1;
    }

    /** Where your voice has been: one red line with a paper edge, broken where you breathed and at an octave misheard (never a spike off the lane). One path, drawn twice. */
    drawVoiceLine(g, { x, mid, left, head }) {
        const points = this.voice;
        g.beginPath();
        let after = null;
        let any = false;
        for (let i = points.length - 1; i >= 0; i--) {
            const p = points[i];
            if (p.seconds > this.position) continue; // a loop's last time round
            if (after && p.seconds >= after.seconds) break;
            const px = x(p.seconds);
            if (after && after.seconds - p.seconds <= 0.12 && Math.abs(after.midi - p.midi) < 9) g.lineTo(px, mid(p.midi));
            else {
                if (!after && head) g.moveTo(head.x, head.y);
                if (!after && head) g.lineTo(px, mid(p.midi));
                else g.moveTo(px, mid(p.midi));
            }
            any = true;
            if (px < left - 20) break;
            after = p;
        }
        if (!any) return;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        for (const [colour, thick] of [[this.light ? '#fffcf5' : this.ink, 8], [this.voiceRed(), 4.5]]) {
            g.strokeStyle = colour;
            g.lineWidth = thick;
            g.stroke();
        }
    }

    voiceRed() {
        return this.trail ? canvasColor(this.trail) : this.light ? TRAIL.light : TRAIL.dark;
    }

    /** Your voice now: the red line's end, a round dot exactly on the now line at the pitch you sing, a little bigger the louder. At a breath there's none: the line ends where you stopped. */
    drawVoiceDot(g, head, { mid, nowPitch, barH }) {
        if (!head) return;
        const { x: hx, y: hy, r, alpha } = head;
        const rim = 3;
        const target = nowPitch ? nowPitch.pitch + this.transpose : null;
        if (target !== null && this.hint) this.drawWay(g, { hx, hy, r: r + rim, to: mid(target) - (this.hint === 'higher' ? -1 : 1) * (barH / 2 + 6) });
        g.globalAlpha = alpha;
        for (const [radius, colour] of [[r + rim, DOT_RIM], [r, this.voiceRed()]]) {
            g.fillStyle = colour;
            g.beginPath();
            g.arc(hx, hy, radius, 0, Math.PI * 2);
            g.fill();
        }
        g.globalAlpha = 1;
    }

    /** The other parts' names in the strips, each in its own colour, with the dashes its notes are drawn in. After the now line where one would run into it (a phone). */
    edgeNames(g, { left, height, nowX }) {
        g.font = '700 13px Figtree, system-ui, sans-serif';
        g.textBaseline = 'middle';
        const named = (other) => `${other.above ? '\u25b2' : '\u25bc'} ${other.name}`;
        const from = this.others.some((o) => left + 8 + g.measureText(named(o)).width + (o.notes.length ? 34 : 0) > nowX - 10) ? nowX + 12 : left + 8;
        for (const other of this.others) {
            const y = other.above ? (this.chords?.length ? EDGE + 12 : EDGE / 2) : height - EDGE / 2;
            const name = named(other);
            g.fillStyle = this.kept(`name${other.color}`, () => paintInk(other.color));
            g.fillText(name, from, y + 0.5);
            if (!other.notes.length) continue;
            const wide = from + g.measureText(name).width + 9;
            g.strokeStyle = other.color;
            g.lineWidth = 1.5;
            g.setLineDash([4, 3]);
            g.beginPath();
            g.roundRect(wide, y - 5, 25, 10, 4);
            g.stroke();
            g.setLineDash([]);
        }
        g.textBaseline = 'alphabetic';
    }

    /** Your best take's line (game mode's ghost), faint and dashed, under the gems and your voice; a gap where it was silent. */
    drawGhost(g, { x, mid, left, width }) {
        if (!this.ghost?.length) return;
        g.save();
        g.globalAlpha = this.light ? 0.45 : 0.4;
        g.strokeStyle = this.cream;
        g.lineWidth = 2;
        g.setLineDash([5, 5]);
        g.beginPath();
        let open = false;
        for (const p of this.ghost) {
            const px = x(p.seconds);
            if (p.midi === null || px < left - 10 || px > width + 10) {
                open = false;
                continue;
            }
            if (open) g.lineTo(px, mid(p.midi));
            else g.moveTo(px, mid(p.midi));
            open = true;
        }
        g.stroke();
        g.restore();
    }

    /**
     * Your voice so far (Hillel: steady, easy to see, louder is bigger): a ribbon in your colour whose path is your pitch
     * and whose thickness is how loud you sing (to a cap that never hides the notes), fading with age.
     */
    drawTrail(g, { x, mid, barH }) {
        const points = this.voice;
        const scale = between(0.85, barH / 34, 1.3);
        const half = (p) => (2.5 + 4.5 * (p.level ?? 0.5)) * scale; // the ribbon's half-thickness, px
        g.fillStyle = canvasColor(this.trail) ?? this.color;
        for (let i = 1; i < points.length; i++) {
            const [a, b] = [points[i - 1], points[i]];
            if (b.seconds - a.seconds > 0.12) continue; // a breath: the ribbon breaks
            if (b.seconds <= a.seconds || b.seconds > this.position) continue; // a loop's last time round
            const age = this.position - b.seconds;
            g.globalAlpha = 0.6 * Math.min(a.alpha ?? 1, b.alpha ?? 1) * Math.max(0, 1 - age / 4);
            if (g.globalAlpha <= 0) continue;
            const [ax, bx, ay, by] = [x(a.seconds), x(b.seconds), mid(a.midi), mid(b.midi)];
            g.beginPath();
            g.moveTo(ax, ay - half(a));
            g.lineTo(bx, by - half(b));
            g.lineTo(bx, by + half(b));
            g.lineTo(ax, ay + half(a));
            g.closePath();
            g.fill();
        }
        g.globalAlpha = 1;
    }

    /** Your voice's dot now: where (`x`, `y`), its radius `r`, how strong (`alpha`), how loud, and `since` it came in; null with no voice. */
    headNow({ x, mid, nowX, barH, top, bottom, dt, still }) {
        const last = this.voice.at(-1);
        // Points keep coming while you sing, hold or fade: the head stays until the fade is over.
        const live = !!last && this.voiceAge() < 0.1;
        if (last && this.host?.dataset && this.host.dataset.head !== (live ? 'live' : 'off')) this.host.dataset.head = live ? 'live' : 'off'; // for the flows
        if (!live) {
            if (this.liveFrom !== null) this.goneAt = this.position;
            this.liveFrom = null;
            this.headSize = null;
            return null;
        }
        if (this.liveFrom === null || this.liveFrom > this.position) {
            this.liveFrom = this.position;
            this.cameInAt = this.goneAt === null || this.goneAt > this.position || this.position - this.goneAt >= CAME_IN ? this.position : null;
        }
        const level = last.level ?? 0.5;
        const goal = dotRadius(barH, level);
        // The glow's loudness falls slowly, so it never jitters.
        const toward = (from, to, seconds) => (this.headSize && !still ? from + (to - from) * (1 - Math.exp(-dt / seconds)) : to);
        this.glowLevel = toward(this.glowLevel, level, level > this.glowLevel ? 0.06 : 0.4);
        this.headSize = toward(this.headSize, goal, HEAD_EASE);
        // A voice off the lane waits at its edge; on it, the dot is always at its own pitch.
        return { x: Math.min(nowX, x(last.seconds)), y: between(top, mid(last.midi), bottom), r: this.headSize, alpha: last.alpha ?? 1, loud: still ? 0.5 : this.glowLevel, since: this.cameInAt === null ? Infinity : this.position - this.cameInAt };
    }

    /** A colour worked out once for this theme. */
    kept(key, make) {
        const name = `${key}|${this.color}|${this.ink}|${this.cream}|${this.faint}`;
        if (!this.colours.has(name)) this.colours.set(name, make());
        return this.colours.get(name);
    }

    /**
     * Your voice's glow, behind the notes so it never veils a word: wider the louder you sing, and swelling for a moment as
     * your voice comes in. Game mode's is a spray of pixels.
     */
    drawGlow(g, { x, y, r, alpha, loud, since }, { small, game, still }) {
        const bloom = still ? 1 : 1 + 0.35 * (1 - easeOut(clamp01(since / 0.5)));
        const own = canvasColor(this.trailGlow) ?? canvasColor(this.trail) ?? this.color;
        // Lit in the dark; in a light theme, dark enough to see.
        const colour = this.kept(`glow${own}`, () => (!this.light ? mixColor(own, '#ffffff', 0.3) : contrast(own, this.ink) >= 3 ? own : mixColor(own, '#000000', 0.45)));
        if (game) {
            const ratio = window.devicePixelRatio || 1;
            const cell = Math.round((small ? 2 : 3) * ratio) / ratio;
            const across = ((r + (small ? 12 + 6 * loud : 30 + 10 * loud)) * bloom) / cell;
            if (!(Math.abs(across - this.glowCells) < 0.75)) this.glowCells = Math.round(across); // a steady size, so its pixels don't flicker
            const n = this.glowCells;
            // Its pixels belong to the dot, on whole screen pixels, so they never crawl as it moves.
            const corner = (middle) => Math.round((middle - (n + 0.5) * cell) * ratio) / ratio;
            g.globalAlpha = alpha * (this.light ? 0.6 : 0.8);
            g.imageSmoothingEnabled = false;
            g.drawImage(pixelGlow(colour, n), corner(x), corner(y), (2 * n + 1) * cell, (2 * n + 1) * cell);
            g.imageSmoothingEnabled = true;
        } else {
            const size = (r + (small ? 14 + 8 * loud : 40 + 12 * loud)) * bloom;
            g.globalAlpha = alpha * (this.light ? 0.4 : 0.85);
            g.drawImage(softGlow(colour), x - size, y - size, 2 * size, 2 * size);
        }
        g.globalAlpha = 1;
    }

    /**
     * Your voice now: a dot in your colour inside a ring of the text's colour and one of the page's, so it stands off any
     * gem in any theme (they differ in lightness, never only in hue), with a gap of the page's round it; sized by the bar and
     * your loudness (dotRadius), and fading through a dropout rather than vanishing. Out of tune: an arrow and a dashed lead
     * to the bar. After a breath it's a hollow ring where you stopped, and a dashed one marks where the next note starts.
     * Plain discs, no canvas shadow (dear on an old phone).
     */
    drawHead(g, head, { x, mid, nowPitch, seconds, barH }) {
        const last = this.voice.at(-1);
        if (!last) return;
        if (head) {
            const { x: hx, y: hy, r, alpha, loud } = head;
            const target = nowPitch ? nowPitch.pitch + this.transpose : null;
            if (target !== null && this.hint) this.drawWay(g, { hx, hy, r, to: mid(target) - (this.hint === 'higher' ? -1 : 1) * (barH / 2 + 6) });
            const trail = canvasColor(this.trail) ?? this.color;
            // Its middle is its trail's colour, unless that's lost in its rings (the landing's white trail).
            const core = this.kept(`core${trail}`, () => (contrast(trail, this.cream) < 1.5 || contrast(trail, this.ink) < 1.5 ? canvasColor(this.trailGlow) ?? this.color : trail));
            const halo = Math.max(3, 0.18 * r);
            const ring = Math.max(3, 0.22 * r);
            const gap = barH < SMALL_BAR ? 2 - loud : 3 - 2 * loud; // thinner as the dot grows, so a short note isn't swallowed
            g.globalAlpha = alpha;
            for (const [radius, colour] of [[r + gap, this.ink], [r - halo, this.cream], [r - halo - ring, core]]) {
                g.fillStyle = colour;
                g.beginPath();
                g.arc(hx, hy, radius, 0, Math.PI * 2);
                g.fill();
            }
            g.globalAlpha = 1;
            return;
        }
        if (last.seconds > this.position || this.position - last.seconds >= 2) return;
        // A breath: a hollow ring where you stopped, and the next note's start marked.
        const quiet = dotRadius(barH);
        const circle = (cx, cy, radius, dash = []) => {
            for (const [colour, thick, dashes] of [[this.ink, 5.5, []], [this.cream, 2.5, dash]]) {
                g.strokeStyle = colour;
                g.lineWidth = thick;
                g.setLineDash(dashes);
                g.beginPath();
                g.arc(cx, cy, radius, 0, Math.PI * 2);
                g.stroke();
            }
            g.setLineDash([]);
        };
        g.globalAlpha = Math.max(0.3, last.alpha ?? 1);
        circle(x(last.seconds), mid(last.midi), 0.6 * quiet);
        g.globalAlpha = 1;
        const next = this.notes.find((n) => seconds(n.beat) > this.position);
        // Beside its gem, never over its word.
        const small = Math.max(6, 0.55 * quiet);
        if (next) circle(x(seconds(next.beat)) - small - 4, mid(next.pitch + this.transpose), small, [3, 3]);
    }

    /**
     * No voice heard on your turn: an empty ring where the dot would be, eight dashes on the now line at the note's pitch,
     * after UNHEARD seconds of your notes (rests hold the count; hearing you, a pause, a seek or a loop clears it). No words.
     */
    drawUnheard(g, { mid, nowX, nowNote, barH, dt, still }) {
        const moved = this.position - (this.unheardAt ?? this.position);
        this.unheardAt = this.position;
        const heard = this.voiceAge() < 0.1;
        if (!this.listening || heard || moved < 0 || moved > 0.5) this.unheard = 0;
        else if (nowNote) this.unheard = (this.unheard ?? 0) + moved;
        const on = this.listening && !!nowNote && this.unheard >= UNHEARD;
        if (on) this.unheardPitch = nowNote.pitch + this.transpose;
        this.unheardAlpha = heard ? 0 : still ? Number(on) : clamp01((this.unheardAlpha ?? 0) + (on ? dt / 0.3 : -dt / 0.15));
        if (this.host?.dataset && (this.host.dataset.unheard !== undefined) !== on) on ? (this.host.dataset.unheard = '') : delete this.host.dataset.unheard; // for the flows
        if (!this.unheardAlpha) return;
        const r = 1.2 * dotRadius(barH);
        const eighth = (2 * Math.PI * r) / 8;
        g.globalAlpha = this.unheardAlpha;
        for (const [colour, thick, dashes] of [[this.ink, 6, []], [this.cream, 3, [0.6 * eighth, 0.4 * eighth]]]) {
            g.strokeStyle = colour;
            g.lineWidth = thick;
            g.lineCap = 'butt';
            g.setLineDash(dashes);
            g.beginPath();
            g.arc(nowX, mid(this.unheardPitch), r, 0, Math.PI * 2);
            g.stroke();
        }
        g.setLineDash([]);
        g.globalAlpha = 1;
    }

    /** Out of tune: from the dot's edge a dashed lead to the bar's near edge (`to`), an arrow the way to go, and the hint in words. */
    drawWay(g, { hx, hy, r, to }) {
        const up = this.hint === 'higher';
        const way = up ? -1 : 1;
        if ((to - hy) * way - r > 4) {
            for (const [colour, thick, dashes] of [[this.ink, 5.5, []], [this.cream, 2.5, [4, 4]]]) {
                g.strokeStyle = colour;
                g.lineWidth = thick;
                g.setLineDash(dashes);
                g.beginPath();
                g.moveTo(hx, hy + way * r);
                g.lineTo(hx, to);
                g.stroke();
            }
            g.setLineDash([]);
        }
        const ay = hy + way * (r + 8);
        g.beginPath();
        g.moveTo(hx - 7, ay - way * 5);
        g.lineTo(hx + 7, ay - way * 5);
        g.lineTo(hx, ay + way * 6);
        g.closePath();
        g.lineJoin = 'round';
        for (const [colour, thick] of [[this.ink, 8], [this.cream, 4]]) {
            g.strokeStyle = colour;
            g.lineWidth = thick; // half of it outside the arrow
            g.stroke();
        }
        g.fillStyle = this.color;
        g.fill();
        if (this.hintText) this.chip(g, hx + r + 10, hy - way * Math.max(14, 0.5 * r + 8), this.hintText);
    }

    /** A tick on a lit bar: it keeps it, so a hit isn't colour alone. */
    /** The hint in words: a pill in your colour from `left`, centred on `cy`, kept on the canvas. */
    chip(g, left, cy, text) {
        g.font = '700 13px system-ui, sans-serif';
        const w = g.measureText(text).width + 22;
        const h = 26;
        const { clientWidth: width, clientHeight: height } = this.canvas;
        const x0 = Math.min(left, width - w - 4);
        const y0 = Math.max(EDGE, Math.min(height - EDGE - h, cy - h / 2));
        g.fillStyle = this.color;
        g.beginPath();
        g.roundRect(x0, y0, w, h, h / 2);
        g.fill();
        g.fillStyle = shades(this.color, { light: this.light }).ink;
        g.textBaseline = 'middle';
        g.fillText(text, x0 + 11, y0 + h / 2 + 0.5);
    }
    breathMark(g, cx, cy, size) {
        breathComma(g, cx, cy, size, this.cream);
    }
    bar(g, x, y, w, h, stroke = false) {
        const r = Math.min(6, h / 2, Math.max(0, w) / 2);
        g.beginPath();
        g.roundRect ? g.roundRect(x, y, Math.max(0, w), h, r) : g.rect(x, y, Math.max(0, w), h);
        if (stroke) g.stroke();
        else g.fill();
    }

}
