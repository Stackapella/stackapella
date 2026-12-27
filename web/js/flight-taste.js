// The first line of a song, heard once in Fly the Song's list before it's chosen (components/flight-picker.js; docs/design-rules.md): the voice the song's own page
// plays, softly, scheduled on the sound's own clock. Fetched, and its sound with it, only as somebody asks to hear one.

import { renderGuide } from './guides.js';
import { partVoice } from './guide-voice.js';
import { tuneOf } from './kite-game.js';
import { onHush } from './audio.js';

const SOFT = 0.5; // a list isn't a concert
const LEAST = 2.5; // seconds: a line shorter than this goes on into the next, or it's over before it's known
const MOST = 12; // and a longer one fades here
const FADES = 0.25;

/** Where the tune's first line is, seconds from the song's beginning: `{ from, to }`, from its first note to the end of its last. */
export function firstLine(template) {
    const spb = 60 / (template.tempo || 80);
    const notes = tuneOf(template).guide.notes.filter((note) => Number.isFinite(note.pitch));
    const listed = (template.sections ?? []).flatMap((section) => section.phrases ?? []);
    const from = notes[0].beat * spb;
    let to = Math.max(...notes.map((note) => note.beat + note.length)) * spb;
    for (const [, end] of listed) {
        const last = notes.findLast((note) => note.beat < end - 0.01);
        if (!last || (last.beat + last.length) * spb - from < LEAST) continue;
        to = (last.beat + last.length) * spb;
        break;
    }
    return { from, to: Math.min(to, from + MOST) };
}

/** The tune of `template` as its page plays it, `{ samples, offsetSeconds }`, at `sampleRate`. */
export function tuneOfSong(template, sampleRate) {
    const part = tuneOf(template);
    return partVoice(template, part, sampleRate, () => renderGuide({ templateId: template.id, templateVersion: template.version, part, tempo: template.tempo, sampleRate, human: 'full' }));
}

/** Plays that line once; `ended()` when it's over or something else is about to sound. Answers how to stop it. */
export function playLine(ctx, { samples, offsetSeconds }, { from, to }, ended) {
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    const [source, gain] = [ctx.createBufferSource(), ctx.createGain()];
    source.buffer = buffer;
    source.connect(gain).connect(ctx.destination);
    const starts = ctx.currentTime + 0.04;
    const into = Math.max(0, from - offsetSeconds - 0.06); // the breath of a consonant before its note
    const over = starts + (to - offsetSeconds - into) + FADES;
    gain.gain.setValueAtTime(0, starts);
    gain.gain.linearRampToValueAtTime(SOFT, starts + 0.04);
    gain.gain.setValueAtTime(SOFT, over - FADES);
    gain.gain.linearRampToValueAtTime(0, over);
    source.start(starts, into);
    source.stop(over);
    let done = false;
    const end = () => {
        if (done) return;
        done = true;
        unhush();
        ended();
    };
    source.onended = end;
    const stop = () => {
        if (done) return;
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, 0.02);
        source.stop(now + 0.12);
        end();
    };
    const unhush = onHush(stop);
    return stop;
}
