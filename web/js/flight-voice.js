// Whether a flight can be the recording an AI choir's voice is made from, and the asking (docs/kite-game-plan.md, "A choir of you"). The game forgives far
// more than the renderer does, so a happy flight may still make no voice. It's checked here first, on the device, by the renderer's own rules
// (voices/scripts/ref_prep.py) each a little stricter, and a flight that doesn't pass is never offered one: nothing is said about their singing.

import { choirAskedFrom, choirKey } from './flight-choir.js';
import { api } from './api.js';
import { clipSecondsFor, makeFromVoice, ownChoir, sendClip, termsNeeded, tunePart } from './own-choir.js';
import { count } from './usage.js';

// The renderer's rule, and ours.
const SECONDS = [17.3, 21.7]; // 17 to 22, a stretch of whole phrases
const FIT = 0.68; // 0.6 of the notes' time sung
const NEAR = 0.75; // within this many semitones, as theirs
const TUNING = 0.5; // each phrase's own tuning, this far sharp or flat at most, as theirs
const LEVEL = [-32, -8]; // -35 to -6 dBFS
const QUIET = 30; // 28 dB between the singing and the room
const LAGS = Array.from({ length: 11 }, (_, i) => -0.1 + i * 0.05); // a phrase sung a little late is still that phrase
const LEAD = 0.2;
const TAIL = 0.15;
const BREATH = 0.25;

const middle = (list) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);
const db = (power) => 10 * Math.log10(power + 1e-12);

/** The notes as whole phrases, `[[{ start, end, midi }]]`, in the take's own seconds: apart at a rest, or at a breath with a note before it long enough to take it from. */
export function phrasesOf(notes, { beatSeconds, startSeconds, shift = 0, stopBeat = null }) {
    const sung = notes.filter((note) => stopBeat === null || note.beat < stopBeat).map((note) => ({ start: note.beat * beatSeconds - startSeconds, end: (note.beat + note.length) * beatSeconds - startSeconds, midi: note.pitch + shift, breath: !!note.br }));
    const phrases = [];
    for (const [i, note] of sung.entries()) {
        const before = sung[i - 1];
        const long = before ? before.end - before.start : 0;
        if (before && note.breath && note.start - before.end < 0.05 && long > 0.6) before.end = note.start - Math.min(BREATH, long * 0.3);
        if (!before || note.start - before.end > 0.05) phrases.push([]);
        phrases.at(-1).push(note);
    }
    return phrases;
}

/**
 * Whether a take of the tune would make a voice: `{ ok, octave, best }`. `track` is trackInWorker's, `octave` the one it was sung in against the tune in this
 * key (0, 12 or -12 and so on), `best` the closest stretch's numbers, for a test. Pure.
 */
export function voiceFrom({ samples, sampleRate, startSeconds, beatSeconds, notes, track, shift = 0, stopBeat = null }) {
    const phrases = phrasesOf(notes, { beatSeconds, startSeconds, shift, stopBeat });
    const heard = Array.from(track.hz, (hz) => (hz > 0 ? 69 + 12 * Math.log2(hz / 440) : null));
    const during = (note, lag = 0) => heard.slice(Math.max(0, Math.round((note.start + lag) * track.rate)), Math.max(0, Math.round((note.end + lag) * track.rate)));
    const octave = 12 * Math.round(middle(phrases.flat().flatMap((note) => during(note).filter((midi) => midi !== null).map((midi) => midi - note.midi))) / 12) || 0;
    // Each phrase by itself: how much of it is on its notes, where it was sung and in its own tuning.
    const fits = phrases.map((phrase) => {
        const tries = LAGS.map((lag) => {
            const off = phrase.flatMap((note) => during(note, lag).map((midi) => (midi === null ? 99 : midi - note.midi - octave)));
            const tuning = Math.max(-TUNING, Math.min(TUNING, middle(off.filter((x) => Math.abs(x) < 1.5))));
            return { hit: off.filter((x) => Math.abs(x - tuning) < NEAR).length, all: off.length };
        });
        return tries.reduce((best, each) => (each.hit / (each.all || 1) > best.hit / (best.all || 1) ? each : best));
    });
    const power = (from, to) => {
        const [a, b] = [Math.max(0, Math.round(from * sampleRate)), Math.min(samples.length, Math.round(to * sampleRate))];
        let sum = 0;
        let clipped = 0;
        for (let i = a; i < b; i++) {
            sum += samples[i] * samples[i];
            if (Math.abs(samples[i]) >= 0.999) clipped += 1;
        }
        return { sum, frames: Math.max(0, b - a), clipped };
    };
    let best = null;
    for (let i = 0; i < phrases.length; i++) {
        for (let j = i; j < phrases.length; j++) {
            const from = Math.max(0, phrases[i][0].start - LEAD);
            const to = phrases[j].at(-1).end + TAIL;
            const seconds = to - from;
            if (seconds > SECONDS[1] || to > samples.length / sampleRate) break;
            if (seconds < SECONDS[0] || phrases[i][0].start < 0) continue;
            const inside = fits.slice(i, j + 1);
            const fit = inside.reduce((sum, { hit }) => sum + hit, 0) / (inside.reduce((sum, { all }) => sum + all, 0) || 1);
            const loud = phrases.slice(i, j + 1).flat().map((note) => power(note.start, note.end));
            const level = db(loud.reduce((sum, each) => sum + each.sum, 0) / Math.max(1, loud.reduce((sum, each) => sum + each.frames, 0)));
            const frames = [];
            for (let at = from; at + 0.02 <= to; at += 0.02) frames.push(power(at, at + 0.02));
            const floor = frames.map(({ sum, frames: n }) => db(sum / Math.max(1, n))).sort((a, b) => a - b); // silence counts, as the renderer counts it: a mic may go fully silent between the lines
            const quiet = level - (floor[Math.floor(floor.length * 0.05)] ?? -120);
            const clipped = frames.reduce((sum, each) => sum + each.clipped, 0);
            const ok = fit >= FIT && level >= LEVEL[0] && level <= LEVEL[1] && quiet >= QUIET && clipped === 0;
            if (!best || (ok && !best.ok) || (ok === best.ok && fit > best.fit)) best = { ok, seconds, fit, level, quiet, clipped };
        }
    }
    return { ok: !!best?.ok, octave, best };
}

/** The same for the flight just sung (`flown`), of the tune of a song a voice is made from (`clip`: own-choir-state.js, clipSongs). False when it can't be told. */
export async function flightVoice(flown, template, clip) {
    const [{ trackInWorker }, { bleedCheck }] = await Promise.all([import('./pitchtrack.js'), import('./quality.js')]);
    const { samples, sampleRate } = flown.take;
    const { notes } = template.parts.find((part) => part.key === tunePart(template)).guide;
    const take = { beatSeconds: flown.course.secondsPerBeat, startSeconds: startOf(flown) };
    const track = await trackInWorker(samples, sampleRate);
    if (bleedCheck(samples, sampleRate, { ...take, notes, track })) return { ok: false }; // the music is in it
    return voiceFrom({ ...take, samples, sampleRate, notes, track, shift: flown.course.shift, stopBeat: clip.stopBeat ?? null });
}

const startOf = ({ slot }) => slot.offsetSeconds + (slot.nudgeSeconds || 0);

/**
 * Asked for, once they've agreed (their yes is kept first, with the terms' own version): `from` their saved voice, or the flight itself, whose first half
 * minute goes as the clip. The song is made in the flight's key. Answers the request; refusals are own-choir.js's.
 */
export async function askForChoir({ flown, template, from, octave = 0, clip = null, turnstileToken = null }) {
    if (termsNeeded()) ownChoir.data = (await api.ownChoir.consent({ version: ownChoir.data.termsVersion })).data;
    const { shift, secondsPerBeat } = flown.course;
    const key = choirKey(shift);
    const request =
        from === 'voice'
            ? await makeFromVoice(template.id, { transpose: key, turnstileToken })
            : await sendClip({
                  templateId: template.id,
                  clipTemplateId: template.id,
                  clipTranspose: key,
                  transpose: key,
                  octave: Math.max(-12, Math.min(12, shift + octave - key)),
                  guide: !flown.speaker,
                  partKey: tunePart(template),
                  samples: flown.take.samples,
                  sampleRate: flown.take.sampleRate,
                  startSeconds: startOf(flown),
                  clipSeconds: clipSecondsFor(template, clip?.stopBeat ?? null, secondsPerBeat),
                  turnstileToken,
              });
    choirAskedFrom(request.id, flown.slot.id);
    count('flight_choir_asked');
    return request;
}
