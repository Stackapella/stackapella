// A choir to hear before making one (Hillel's two guest screens, 2026-12-08: "for now use 1b but once we get a real AI singer
// we'll change over to 1a with a sample to play"). This is the only switch between them: while it's null the guest's page is
// 1b's three steps; filled in, 1a's roll and Play (components/choir-guest.js). The audio must be a singer's whose licence lets
// it be played here, sung by AI in a voice like theirs. A sample with anything missing, or that doesn't load, is none.
//
//   { audio: '/audio/choir-sample.m4a', // a path here, or a full address that allows this site to read it
//     song: 'amazing-grace',            // its library song, whose own notes draw the roll
//     parts: ['soprano', 'alto', 'tenor', 'bass'],
//     seconds: 12,                      // about how long: the length shown is the file's own
//     startBeat: 0, startSeconds: 0 }   // the song's beat at which the audio begins, and any quiet before it (both optional)

import { mockWanted } from './api-mode.js';
import { session } from './storage.js';

export const CHOIR_SAMPLE = null;

const whole = (s) => !!s && typeof s.audio === 'string' && !!s.audio && typeof s.song === 'string' && !!s.song && Array.isArray(s.parts) && s.parts.length > 0 && s.seconds > 0;

/** The sample, whole, or null. The flows' own (a tone) comes with the mock API alone. */
export function choirSample() {
    let sample = CHOIR_SAMPLE;
    if (mockWanted()) {
        try {
            sample = JSON.parse(session.get('stackapella.mockChoirSample') || 'null') ?? sample;
        } catch (error) {
            console.info('The mock sample was unreadable', error?.message ?? error);
        }
    }
    return whole(sample) ? sample : null;
}

/**
 * A part's notes as the roll draws them: where each starts and ends in the audio, as shares (0 to 1) of its length. Only
 * what's heard; null when the song has no such part. With `sung`, each one's pitch and word too. Pure.
 */
export function rollRow(template, partKey, { seconds, startBeat = 0, startSeconds = 0, sung = false }) {
    const part = template?.parts?.find((p) => p.key === partKey);
    if (!part?.guide?.notes?.length || !(template.tempo > 0) || !(seconds > 0)) return null;
    const at = (beat) => ((beat - startBeat) * 60) / template.tempo + startSeconds;
    return part.guide.notes
        .map((n) => ({ from: Math.max(startSeconds, at(n.beat)) / seconds, to: Math.min(seconds, at(n.beat + n.length)) / seconds, ...(sung ? { pitch: n.pitch, word: n.lyric ?? '' } : null) }))
        .filter((n) => n.to - n.from > 0.002);
}

/** The sample made ready: its audio decoded and its roll, or null when anything didn't come (within `wait` ms). */
export async function readySample(sample = choirSample(), { wait = 4000 } = {}) {
    if (!sample) return null;
    const load = async () => {
        const { loadTemplate } = await import('./templates.js');
        const [template, response] = await Promise.all([loadTemplate(sample.song), fetch(sample.audio, { credentials: 'omit' })]);
        if (!response.ok) throw new Error(`The sample answered ${response.status}`);
        const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await response.arrayBuffer());
        const about = { ...sample, seconds: buffer.duration };
        const tune = (template.parts.find((p) => p.melody) ?? template.parts[0]).key;
        const rows = sample.parts.map((key) => ({ key, part: template.parts.find((p) => p.key === key), notes: rollRow(template, key, about) }));
        const you = rollRow(template, tune, about);
        if (!you?.length || rows.some((row) => !row.notes?.length)) throw new Error('The sample names parts its song does not have');
        return { buffer, seconds: buffer.duration, rows, you };
    };
    let timer = null;
    const late = new Promise((resolve) => (timer = setTimeout(() => resolve(null), wait))); // a page's patience, never audio
    try {
        return await Promise.race([load(), late]);
    } catch (error) {
        console.warn('The sample choir did not load', error);
        return null;
    } finally {
        clearTimeout(timer);
    }
}
