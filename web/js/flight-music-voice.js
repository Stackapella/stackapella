// The singer's own voice, as a good engineer would hand it back to them (docs/fly-replay-plan.md, "The music"): the rumble gone, a slow hand on
// the fader so the shy notes come up, its tone brought a little toward a voice sung near a good mic, sharpness softened only where it's sharp, and held gently
// together. Never its pitch, and never its time. Only for hearing a flight again: the take that's kept and scored is as it was sung.
//
// Made to be quick: three minutes of singing is ready while the fireworks are out, on a slow phone too. Filters run over a short piece at a time in
// tight loops, and whatever only has to be known now and then (levels, how hard to press) is worked out once a piece.

import { fft } from './dsp.js';

const PIECE = 64; // samples: a millisecond and a bit
const BREATH = 1.5; // dB, what an "s" or a "t" is held back by: near a phone they're sharper than in a room
const LOUD = -23; // dB, where the voice is put before it's held together
/** A usual voice sung near a mic, against its whole, in dB: from 100 Hz, 250, 500, 1k, 2k, 4k and 8k up. */
const EDGES = [100, 250, 500, 1000, 2000, 4000, 8000, 14000];
const USUAL = [-9, -5, -5.5, -10, -15, -21, -28];

const db = (power) => 10 * Math.log10(power + 1e-12);
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

/** A second-order filter that runs over `buffer` from `from` to `to`, in place, and goes on where it left off. `type`: highpass, lowpass, peak, lowshelf or highshelf. */
export function filter(type, hertz, { gain = 0, q = 0.707, rate }) {
    const w = (2 * Math.PI * Math.min(hertz, rate * 0.45)) / rate;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    const A = 10 ** (gain / 40);
    const r = 2 * Math.sqrt(A) * alpha;
    const [b, a] = {
        highpass: () => [[(1 + cos) / 2, -(1 + cos), (1 + cos) / 2], [1 + alpha, -2 * cos, 1 - alpha]],
        lowpass: () => [[(1 - cos) / 2, 1 - cos, (1 - cos) / 2], [1 + alpha, -2 * cos, 1 - alpha]],
        peak: () => [[1 + alpha * A, -2 * cos, 1 - alpha * A], [1 + alpha / A, -2 * cos, 1 - alpha / A]],
        lowshelf: () => [[A * (A + 1 - (A - 1) * cos + r), 2 * A * (A - 1 - (A + 1) * cos), A * (A + 1 - (A - 1) * cos - r)], [A + 1 + (A - 1) * cos + r, -2 * (A - 1 + (A + 1) * cos), A + 1 + (A - 1) * cos - r]],
        highshelf: () => [[A * (A + 1 + (A - 1) * cos + r), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - r)], [A + 1 - (A - 1) * cos + r, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - r]],
    }[type]();
    return biquad(b.map((v) => v / a[0]), [a[1] / a[0], a[2] / a[0]]);
}

/** The same from its own numbers (`a` without the leading 1). */
export function biquad([b0, b1, b2], [a1, a2]) {
    let s1 = 0;
    let s2 = 0;
    return (buffer, from = 0, to = buffer.length) => {
        let z1 = s1;
        let z2 = s2;
        for (let i = from; i < to; i++) {
            const x = buffer[i];
            const y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            buffer[i] = y;
        }
        s1 = Math.abs(z1) < 1e-20 ? 0 : z1; // a filter left to die away in silence is slow on some machines
        s2 = Math.abs(z2) < 1e-20 ? 0 : z2;
    };
}

/** The balance of `samples` between EDGES, in dB against the whole, over the moments that `sung(middle)` says count. */
function balanceOf(samples, rate, sung) {
    const size = 2048;
    const window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    const power = new Float64Array(EDGES.length - 1);
    const band = Int8Array.from({ length: size / 2 }, (_, k) => EDGES.findLastIndex((hertz) => hertz <= (k * rate) / size));
    const every = Math.max(size, Math.round(samples.length / 400)); // four hundred looks at it are plenty
    for (let at = 0; at + size <= samples.length; at += every) {
        if (!sung(at + size / 2)) continue;
        const re = new Float64Array(size);
        const im = new Float64Array(size);
        for (let i = 0; i < size; i++) re[i] = samples[at + i] * window[i];
        fft(re, im);
        for (let k = 1; k < size / 2; k++) if (band[k] >= 0 && band[k] < power.length) power[band[k]] += re[k] ** 2 + im[k] ** 2;
    }
    const whole = db(power.reduce((sum, p) => sum + p, 0));
    return [...power].map((p) => db(p) - whole);
}

/** `samples` (one voice, at `rate`) treated: a new Float32Array as long, its singing at about LOUD. Silence stays silence. */
export function kinder(samples, rate) {
    const out = Float32Array.from(samples);
    const rumble = [filter('highpass', 75, { rate }), filter('highpass', 75, { rate })];
    for (const run of rumble) run(out);

    // How loud it is, every hundredth of a second: all of it, and its sung sound alone, without the breath of an "s" or a "t".
    const hop = Math.round(rate / 100);
    const count = Math.max(1, Math.ceil(out.length / hop));
    const level = new Float32Array(count);
    const sung = new Float32Array(count);
    const breath = new Float32Array(count); // 0: a sung sound, 1: an "s"
    const low = [filter('lowpass', 1500, { rate }), filter('lowpass', 1500, { rate })];
    const piece = new Float32Array(hop);
    let [held, heldSung] = [0, 0];
    for (let n = 0; n < count; n++) {
        const end = Math.min(out.length, (n + 1) * hop) - n * hop;
        for (let i = 0; i < hop; i++) piece[i] = i < end ? out[n * hop + i] : 0;
        let sum = 0;
        for (let i = 0; i < hop; i++) sum += piece[i] * piece[i];
        for (const run of low) run(piece);
        let body = 0;
        for (let i = 0; i < hop; i++) body += piece[i] * piece[i];
        held += (sum / hop - held) * 0.28; // about 30 ms
        heldSung += (body / hop - heldSung) * 0.28;
        level[n] = db(held);
        sung[n] = db(heldSung);
        breath[n] = clamp((db(sum / hop) - db(body / hop) - 4) / 5, 0, 1);
    }
    const top = [...level].sort((a, b) => a - b)[Math.floor(count * 0.9)];
    if (top < -75) return out.fill(0);
    const gate = top - 26;

    // The fader: each moment's sung level over a third of a second, most of the way to the usual, slowly (an "s" is quiet beside its vowel, and stays so); and quiet between the notes made quieter.
    const smooth = new Float32Array(count);
    const singing = [];
    for (let n = 0; n < count; n++) {
        let sum = 0;
        let loud = 0;
        for (let k = Math.max(0, n - 15); k < Math.min(count, n + 16); k++) if (sung[k] > gate) (sum += 10 ** (sung[k] / 10)), loud++;
        smooth[n] = loud > 5 ? db(sum / loud) : NaN;
        if (loud > 5) singing.push(smooth[n]);
    }
    const usual = singing.sort((a, b) => a - b)[Math.floor(singing.length * 0.6)] ?? top;
    const fader = new Float32Array(count + 1);
    let hand = 0;
    for (let n = 0; n < count; n++) {
        hand += ((Number.isNaN(smooth[n]) ? hand * 0.98 : clamp((usual - smooth[n]) * 0.7, -7, 8)) - hand) * 0.09;
        fader[n] = hand;
    }
    for (let n = count - 2; n >= 0; n--) fader[n] = fader[n + 1] + (fader[n] - fader[n + 1]) * 0.5; // the hand sees the note coming
    let hush = 0;
    for (let n = 0; n < count; n++) {
        const under = level[Math.min(count - 1, n + 2)] - (gate - 8);
        const want = under < 0 ? Math.max(-14, under * 0.8) : 0;
        hush += (want - hush) * (want < hush ? 0.17 : 0.75);
        const hiss = (breath[Math.max(0, n - 1)] + breath[n] + breath[Math.min(count - 1, n + 1)]) / 3;
        fader[n] = 10 ** ((fader[n] - hiss * (Math.max(0, fader[n]) + BREATH) + hush) / 20);
    }
    fader[count] = fader[count - 1];

    // Its tone: only as far as it is from a usual voice, and never far.
    const balance = balanceOf(out, rate, (i) => level[Math.min(count - 1, Math.round(i / hop))] > gate);
    const off = balance.map((d, i) => USUAL[i] - d);
    const tone = [
        filter('lowshelf', 180, { gain: clamp(off[0] * 0.4, -3, 2.5), q: 0.7, rate }),
        filter('peak', 380, { gain: clamp(off[1] * 0.5, -4, 1), q: 0.8, rate }),
        filter('peak', 1300, { gain: clamp(off[3] * 0.5, -4, 2), q: 0.8, rate }),
        filter('peak', 3000, { gain: clamp(off[4] * 0.65, -3, 5), q: 0.7, rate }),
        filter('highshelf', 5200, { gain: clamp(off[5] * 0.6, -3, 5.5) * 0.7, q: 0.6, rate }),
        filter('highshelf', 9500, { gain: clamp(off[6] * 0.5, -3, 5) * 0.5, q: 0.7, rate }),
    ];
    // Two bands that bite, each turned down for as long as it stands out: a hard vowel, then an "s".
    const ease = (ms) => 1 - Math.exp(-PIECE / ((ms / 1000) * rate));
    const [whole60, band8, down, back] = [ease(60), ease(8), ease(5), ease(35)];
    const biting = [[3100, -11, 6], [7200, -13, 9]].map(([hertz, over, most]) => ({
        parts: [filter('highpass', hertz / 1.45, { rate }), filter('lowpass', hertz * 1.45, { rate })], over, most, loud: 0, all: 0, cut: 0, gain: 0,
    }));
    const side = new Float32Array(PIECE);
    let power = 0;
    for (let from = 0; from < out.length; from += PIECE) {
        const to = Math.min(out.length, from + PIECE);
        for (let i = from; i < to; i++) {
            const n = Math.floor(i / hop);
            out[i] *= fader[n] + ((fader[n + 1] - fader[n]) * (i - n * hop)) / hop;
        }
        for (const run of tone) run(out, from, to);
        for (const bite of biting) {
            for (let i = from; i < to; i++) side[i - from] = out[i];
            for (const run of bite.parts) run(side, 0, to - from);
            let band = 0;
            let all = 0;
            for (let i = from; i < to; i++) {
                band += side[i - from] ** 2;
                all += out[i] ** 2;
            }
            bite.loud += (band / PIECE - bite.loud) * band8;
            bite.all += (all / PIECE - bite.all) * whole60;
            const over = db(bite.loud) - db(bite.all) - bite.over;
            const want = over > 0 && bite.loud > 6e-7 ? Math.min(bite.most, over * 0.7) : 0;
            bite.cut += (want - bite.cut) * (want > bite.cut ? down : back);
            const gain = 1 - 10 ** (-bite.cut / 20);
            const step = (gain - bite.gain) / PIECE;
            for (let i = from, g = bite.gain; i < to; i++, g += step) out[i] -= side[i - from] * g;
            bite.gain = gain;
        }
        for (let i = from; i < to; i++) power += out[i] * out[i];
    }

    // Held together: 2.2 to 1 from a little under its usual level, soft at the knee, the hand down a moment before a word comes.
    const lift = 10 ** ((LOUD - db(power / out.length)) / 20);
    const [rise, fall, before] = [ease(12), ease(300), ease(120)];
    const heard = new Float32Array(Math.ceil(out.length / PIECE));
    let last = -60;
    for (let n = 0; n < heard.length; n++) {
        const [from, to] = [n * PIECE, Math.min(out.length, (n + 1) * PIECE)];
        let sum = 0;
        for (let i = from; i < to; i++) sum += Math.abs(out[i]);
        const now = 20 * Math.log10((sum / (to - from)) * lift + 1e-6);
        last += (now - last) * (now > last ? rise : fall);
        heard[n] = last;
    }
    for (let n = heard.length - 2; n >= 0; n--) heard[n] = Math.max(heard[n], heard[n + 1] + (-60 - heard[n + 1]) * before);
    let gain = lift;
    for (let n = 0; n < heard.length; n++) {
        const [from, to] = [n * PIECE, Math.min(out.length, (n + 1) * PIECE)];
        const over = heard[n] + 25;
        const cut = over <= -5 ? 0 : over < 5 ? (-0.545 * (over + 5) ** 2) / 20 : -0.545 * over;
        const next = lift * 10 ** (cut / 20);
        const step = (next - gain) / PIECE;
        for (let i = from; i < to; i++, gain += step) out[i] *= gain;
        gain = next;
    }
    return out;
}
