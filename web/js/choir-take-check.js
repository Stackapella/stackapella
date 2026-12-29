// Whether the AI choir's renderer will take a recording, told on the device while the singer still has the mic in hand. The level and the room are measured
// as the renderer measures them (voices/scripts/ref_prep.py: check_window, noise_db, clean_steady_noise), by its own numbers, so nobody is told they can
// make a choir and then refused. RULES are the renderer's: tool/choir_rules_check.py fails when they differ, and tests/fixtures/choir-takes.json has takes
// both sides measure (tests/choir-take-check.test.js, voices/tests/test_choir_takes.py). Pure: nothing here changes the take.

import { fft } from './dsp.js';
import { takeTune } from './choir-take-tune.js';
import { clipOf, MAX_SECONDS } from './own-choir.js';
import { trackInWorker, VOICED_CLARITY } from './pitchtrack.js';

/** The renderer's own numbers, by the names they have there. Never changed here alone. */
export const RULES = Object.freeze({
    LEVEL_DB: [-35, -6], // the singing, dBFS
    NOISE_BELOW_DB: 28, // the room, at least this far under it
    ANYWHERE_PERCENTILE: 5, // the quietest of the take, heard anywhere
    DIGITAL_SILENCE_DB: -100,
    CLEAN_FLOOR_DB: -15, // a steady noise is turned down by this much at most
    CLEAN_OVER: 2,
    CLEAN_STEADY_DB: 3,
    CLEAN_MIN_REST: 1, // seconds of rests it needs to learn the noise from
    CLEAN_QUIET_DB: 45,
    CLIP_MIN_SECONDS: 12, // the stretch the voice is made from (voices/batch/choir.py)
    CLIP_MAX_SECONDS: 24,
});
/** Sung under this beside a room: louder or closer is the thing to try (server/config/own_choir.php, failure_hints: quietSinger). */
export const QUIET_SINGER_DB = -26;

const FRAME = 0.02; // seconds, the renderer's
const HEARD_TO = 12000; // Hz: it listens at 24 kHz
const REST = 0.3; // a rest worth listening in, and MARGIN clear of the notes
const MARGIN = 0.05;
const REACH = 0.2; // a line starts or stops this far from the page, as it follows them
const UNDER = 15; // a voice this far under the singing has stopped
const SOFT_DB = -26; // softer singing is brought up to this to find its tune
const UNSURE = 0.45; // a pitch this clear counts: the renderer keeps one through a song playing behind it, and finds the tune there
const HARDLY_SUNG = 3; // seconds of any voice at all: under this it's the mic, not the tune
const ROOM_OVER = 3; // and so has one no more than this over the quietest of the take, in a louder room

const db = (power) => 10 * Math.log10(power + 1e-24);
const mean = (list) => (list.length ? list.reduce((sum, x) => sum + x, 0) / list.length : 0);
/** As numpy's: between the two nearest. */
function percentile(list, part) {
    const sorted = [...list].sort((a, b) => a - b);
    const at = ((sorted.length - 1) * part) / 100;
    const low = sorted[Math.floor(at)];
    return low + (sorted[Math.ceil(at)] - low) * (at % 1);
}

/** Each 20 ms frame's power. */
function framePowers(samples, sampleRate) {
    const size = Math.round(FRAME * sampleRate);
    return Array.from({ length: Math.floor(samples.length / size) }, (_, f) => {
        let sum = 0;
        for (let i = f * size; i < (f + 1) * size; i++) sum += samples[i] * samples[i];
        return sum / size;
    });
}

/** The take's spectrum as power, a quarter window apart: two real windows to a transform. `top`: the bins the renderer hears. */
function spectrum(samples, sampleRate) {
    const size = sampleRate > 34000 ? 2048 : sampleRate > 17000 ? 1024 : 512;
    const hop = size / 4;
    const bins = size / 2 + 1;
    const count = 1 + Math.floor(samples.length / hop);
    const hann = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    const power = new Float32Array(count * bins);
    for (let t = 0; t < count; t += 2) {
        const [re, im] = [new Float64Array(size), new Float64Array(size)];
        for (let i = 0; i < size; i++) {
            const at = t * hop - size / 2 + i;
            re[i] = (samples[at] ?? 0) * hann[i];
            im[i] = (samples[at + hop] ?? 0) * hann[i];
        }
        fft(re, im);
        for (let k = 0; k < bins; k++) {
            const m = (size - k) % size;
            power[t * bins + k] = ((re[k] + re[m]) ** 2 + (im[k] - im[m]) ** 2) / 4;
            if (t + 1 < count) power[(t + 1) * bins + k] = ((im[k] + im[m]) ** 2 + (re[m] - re[k]) ** 2) / 4;
        }
    }
    return { hop, bins, count, power, seconds: size / sampleRate, top: Math.min(bins, Math.ceil((HEARD_TO / sampleRate) * size)) };
}

/** What's left of each spectrum frame once a steady noise (`quiet`: the frames it's alone in) is turned down as the renderer turns it down; with none, only what it hears at 24 kHz. */
function kept({ bins, count, power, top }, quiet) {
    const noise = Array.from({ length: top }, (_, k) => (quiet.length ? percentile(quiet.map((t) => power[t * bins + k]), 50) / Math.LN2 : 0));
    const floor = 10 ** (RULES.CLEAN_FLOOR_DB / 10);
    return Array.from({ length: count }, (_, t) => {
        let all = 0;
        let left = 0;
        for (let k = 0; k < bins; k++) {
            const cell = power[t * bins + k];
            all += cell;
            if (k >= top) continue;
            let gain = 1;
            if (quiet.length) {
                let near = 0;
                for (let dt = -2; dt <= 2; dt++) for (let dk = -1; dk <= 1; dk++) near += power[Math.min(count - 1, Math.max(0, t + dt)) * bins + Math.min(top - 1, Math.max(0, k + dk))];
                gain = Math.max(1 - (RULES.CLEAN_OVER * noise[k]) / Math.max(near / 15, 1e-30), floor);
            }
            left += cell * gain;
        }
        return all > 0 ? left / all : 1;
    });
}

/**
 * How a take of the tune stands by the renderer's rule for its level and its room: `{ problem, levelDb, belowDb, recordedDb, cleaned }`. `problem` is what
 * it would be refused for, 'quiet', 'loud' or 'noisy' (the most fixable first, as it says them), or null; `levelDb` the singing, `belowDb` how far under it
 * the room lies once a steady hum is turned down, `recordedDb` as recorded. `sung` is the tune's lines of notes, in the take's own seconds
 * (choir-take-tune.js: phrasesOf, or takeTune's where they were sung). The take is what's sent (own-choir.js clipOf).
 */
export function takeRoom(samples, sampleRate, sung) {
    const raw = framePowers(samples, sampleRate);
    const end = samples.length / sampleRate;
    const frame = (seconds) => Math.max(0, Math.min(raw.length, Math.round(seconds / FRAME)));
    const loud = percentile(raw.map(db), 90) - 3; // about what the notes come to together
    const phrases = sung.map((line) => line.filter((note) => note.start >= 0 && note.end <= end)).filter((line) => line.length);
    const quietest = percentile(raw.map(db), RULES.ANYWHERE_PERCENTILE);
    const still = raw.map((power) => db(power) < Math.max(loud - UNDER, quietest + ROOM_OVER));
    // Where each line really starts and stops near where it's written, else as written. Its start is the last rise out of the
    // quiet there: the renderer goes by the voice, so the breath before a line is still its rest.
    const lines = phrases.map((line) => {
        const near = (seconds) => Array.from({ length: Math.round((2 * REACH) / FRAME) + 1 }, (_, i) => frame(seconds - REACH) + i).filter((f) => f > 0 && f < still.length);
        const [first, last] = [line[0].start, line.at(-1).end];
        const start = near(first).findLast((f) => !still[f] && still[f - 1]) ?? frame(first);
        const stop = near(last).find((f) => still[f] && !still[f - 1]) ?? frame(last);
        return { start: start * FRAME, end: stop * FRAME };
    });
    const rests = lines.slice(1).map((line, i) => [lines[i].end, line.start]);
    const spans = rests.filter(([a, b]) => b - a >= REST).map(([a, b]) => [a + MARGIN, b - MARGIN]);
    const inRests = (list) => spans.flatMap(([a, b]) => Array.from({ length: Math.floor((b - a) / 0.1 + 1e-6) }, (_, i) => db(mean(list.slice(frame(a + i * 0.1), frame(a + (i + 1) * 0.1))))));
    const inNotes = (list, from = 0, to = end) => db(mean(lines.filter((line) => line.start >= from - 1e-6 && line.end <= to + 1e-6).flatMap((line) => list.slice(frame(line.start), frame(line.end)))));
    // A steady noise, turned down before it judges: only one it can learn from the rests, and never more than CLEAN_FLOOR_DB.
    const pieces = inRests(raw);
    const rest = pieces.length ? percentile(pieces, 50) : -240;
    const spread = pieces.length ? rest - percentile(pieces, 10) : 0;
    const cleaned = spans.reduce((sum, [a, b]) => sum + b - a, 0) >= RULES.CLEAN_MIN_REST && pieces.length >= 5 && spread <= RULES.CLEAN_STEADY_DB && rest > RULES.DIGITAL_SILENCE_DB && inNotes(raw) - rest < RULES.CLEAN_QUIET_DB;
    const floor = (list, from, to) => percentile(list.slice(from, to).map(db).filter((level, _, all) => level > RULES.DIGITAL_SILENCE_DB || all.every((x) => x <= RULES.DIGITAL_SILENCE_DB)), RULES.ANYWHERE_PERCENTILE);
    const clip = (from, to) => {
        for (let i = Math.max(0, Math.round(from * sampleRate)); i < Math.min(samples.length, to * sampleRate); i++) if (Math.abs(samples[i]) >= 0.999) return true;
        return false;
    };
    // Any stretch of whole lines, as long as the renderer takes, may be the voice: the best of them is the take's.
    const stretches = lines.flatMap((first, i) => lines.slice(i).map((last) => [Math.max(0, first.start - 0.2), Math.min(end, last.end + 0.15)])).filter(([a, b]) => b - a >= RULES.CLIP_MIN_SECONDS && b - a <= RULES.CLIP_MAX_SECONDS);
    const judged = (heard) => (stretches.length ? stretches : [[0, end]]).map(([from, to]) => {
        const under = (list) => {
            const each = spans.filter(([a, b]) => a >= from && b <= to).map(([a, b]) => percentile(list.slice(frame(a), frame(b)).map(db), 25));
            return inNotes(list, from, to) - Math.min(each.length ? Math.max(...each) : Infinity, floor(list, frame(from), frame(to)), floor(list));
        };
        const [levelDb, belowDb] = [inNotes(heard, from, to), under(heard)];
        const problem = levelDb < RULES.LEVEL_DB[0] ? 'quiet' : levelDb > RULES.LEVEL_DB[1] || clip(from, to) ? 'loud' : belowDb < RULES.NOISE_BELOW_DB ? 'noisy' : null;
        return { problem, levelDb, belowDb, recordedDb: under(raw), cleaned: heard !== raw && cleaned };
    }).reduce((best, one) => (!best || (best.problem && (!one.problem || one.belowDb > best.belowDb)) ? one : best), null);
    const asRecorded = judged(raw);
    if (asRecorded.problem !== 'noisy') return asRecorded;
    // Noise in it: judged again as the renderer hears it, up to HEARD_TO, with a steady hum turned down.
    const seen = spectrum(samples, sampleRate);
    const half = seen.seconds / 2;
    const quiet = cleaned ? Array.from({ length: seen.count }, (_, t) => t).filter((t) => spans.some(([a, b]) => (t * seen.hop) / sampleRate - half >= a && (t * seen.hop) / sampleRate + half <= b)) : [];
    const share = kept(seen, quiet);
    return judged(raw.map((power, f) => power * share[Math.min(share.length - 1, Math.round(((f + 0.5) * FRAME * sampleRate) / seen.hop))]));
}

/**
 * A take the worker would refuse that a level can't show (the coordinator's failure spec, from ref_prep): `short`, under
 * 17 s of whole phrases sung (stopped early). `phrases`: [fromBeat, toBeat] pairs; the take's frame of the song's beat 0
 * is at `-startSeconds`. Null when the take passes. Pure. (No breath check before lines here: ai-modal is loosening the
 * worker's edge rule, and a client check on today's would only turn people away sooner; the coordinator, 2026-11-23.)
 */
export const SHORT_PHRASE_SECONDS = 17;
export function takeProblem(samples, sampleRate, { startSeconds = 0, beatSeconds, phrases = [] }) {
    if (!phrases.length || !(beatSeconds > 0)) return null;
    const songEnd = samples.length / sampleRate + startSeconds; // the song's time the take reached
    const whole = phrases.filter(([, to]) => to * beatSeconds <= songEnd).reduce((sum, [from, to]) => sum + (to - from) * beatSeconds, 0);
    return whole < SHORT_PHRASE_SECONDS ? 'short' : null;
}

/** Each 20 ms of a take, dB, in the order sung. */
function frameLevels(samples, sampleRate) {
    const frame = Math.max(1, Math.round(sampleRate * 0.02));
    const levels = [];
    for (let at = 0; at + frame <= samples.length; at += frame) {
        let sum = 0;
        for (let i = at; i < at + frame; i++) sum += samples[i] * samples[i];
        levels.push(10 * Math.log10(sum / frame + 1e-12));
    }
    return levels;
}

const share = (sorted, part) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))];

/** A take's pitch, for finding its tune: a soft one brought up first, so a singer far from the mic is still heard. */
function pitchOf(samples, sampleRate, singingDb) {
    const gain = singingDb < SOFT_DB ? 10 ** ((SOFT_DB - singingDb) / 20) : 1;
    return trackInWorker(gain > 1 ? samples.map((x) => x * gain) : samples, sampleRate, { minClarity: UNSURE });
}

/**
 * The quick check a take's review shows (Hillel's 5a, 2026-12-08): only what's really measured here, by the rule the renderer
 * goes by (takeTune, takeRoom), so a tick is never one we can't stand behind and nobody sends a take that would come back
 * refused. `clear`: a good level, not clipped. `whole`: every line sung to its end, with singing heard in each. `quiet`: the
 * room is far enough under the singing as recorded, with no hum turned down. `problem`: what to sing again for, or null:
 * short, tune (it isn't in the take: said before the room or the level, which would send them off to mend the wrong thing),
 * clipped, quiet (hardly a voice in it at all, too), noisy, or noisyQuiet (they sang softly beside the room, so closer is the
 * thing to try). `moved`: takeTune's, for sending it. `notes` are the tune's, `transpose` how far it was moved for them;
 * `clipSeconds` where the clip ends (clipFrom).
 */
export async function takeChecks(samples, sampleRate, { startSeconds = 0, beatSeconds = 0, phrases = [], notes = [], transpose = 0, clipSeconds = MAX_SECONDS } = {}) {
    const levels = frameLevels(samples, sampleRate);
    const heard = levels.filter((db) => db > -100).sort((a, b) => a - b);
    if (!heard.length) return { clear: false, whole: false, quiet: false, problem: 'quiet', moved: null };
    const singing = share(heard, 0.9);
    const sent = clipOf(samples, sampleRate, startSeconds, clipSeconds);
    const track = await pitchOf(sent.samples, sampleRate, singing);
    const tune = takeTune(track, { notes, beatSeconds, transpose, startSeconds: startSeconds + sent.start / sampleRate, seconds: sent.samples.length / sampleRate });
    const room = takeRoom(sent.samples, sampleRate, tune.lines);
    const voiced = track.hz.reduce((sum, hz, i) => sum + (hz > 0 && track.clarity[i] >= VOICED_CLARITY), 0) / track.rate;
    const problem =
        takeProblem(samples, sampleRate, { startSeconds, beatSeconds, phrases }) ??
        (tune.found ? null : room.problem === 'quiet' && voiced < HARDLY_SUNG ? 'quiet' : 'tune') ??
        { loud: 'clipped', quiet: 'quiet', noisy: room.levelDb < QUIET_SINGER_DB ? 'noisyQuiet' : 'noisy' }[room.problem] ??
        null;
    const clear = room.problem !== 'loud' && room.problem !== 'quiet';
    const end = samples.length / sampleRate + startSeconds;
    // A line is sung when a quarter of it or more is near the singing's own level: a held breath, or a hum of the fridge, isn't.
    const sung = ([from, to]) => {
        const at = (beat) => Math.max(0, Math.floor((beat * beatSeconds - startSeconds) / 0.02));
        const line = levels.slice(at(from), at(to)).sort((a, b) => a - b);
        return line.length > 0 && share(line, 0.75) > singing - 15;
    };
    const whole = beatSeconds > 0 && phrases.length > 0 && clear && phrases.every(([, to]) => to * beatSeconds <= end + 0.25) && phrases.every(sung);
    return { clear, whole, quiet: clear && room.recordedDb >= RULES.NOISE_BELOW_DB, problem, moved: tune.moved };
}
