// The singer's own earlier parts, heard while they record the next (Hillel, 2026-12-22, from a singer: "easier to sing
// well when I can adjust myself to a voice that already exists"). Their latest take of any other part of the same song,
// version and key plays in the studio's beta mode in that part's place, as its guide would: from this device when it's
// here, sent or not, else the one they sent, by the short-lived link My parts gives its own singer. It's only ever played
// as a guide: what's recorded is the mic's, so it's never in the new take's file or its score. Nothing fetched is kept.

import { api } from './api.js';
import { alignedTake } from './beta-outbox.js';
import * as db from './db.js';
import { guideGain, peakDbfs, rmsDbfs } from './levels.js';

const SENT_RATE = 48000; // a sent take is decoded at this, whatever it was recorded at

/** The other parts asked of this singer in the same song, version and key as `part`: `[{ assignmentId, partKey }]`. */
export function earlierParts(part, parts) {
    return (parts ?? [])
        .filter((p) => p.template && p.partKey !== part.partKey && p.template.id === part.template.id && p.template.version === part.template.version && (p.transpose ?? 0) === (part.transpose ?? 0))
        .map((p) => ({ assignmentId: p.id, partKey: p.partKey }));
}

/** A take from the song's start, at the level a guide plays at: `{ id, samples, sampleRate, offsetSeconds }`. */
function asVoice(id, samples, sampleRate) {
    const gain = guideGain(rmsDbfs(samples), 0, peakDbfs(samples));
    return { id, samples: samples.map((s) => s * gain), sampleRate, offsetSeconds: 0 }; // a copy: the take itself is never changed
}

/** Those with a take on this device, by part key. */
export async function takesHere(project) {
    const found = new Map();
    const earlier = project.beta?.earlier ?? [];
    if (!earlier.length) return found;
    const projects = await db.all('projects');
    for (const { assignmentId, partKey } of earlier) {
        const theirs = projects.find((p) => p.id !== project.id && p.beta?.assignmentId === assignmentId && p.template?.version === project.template.version && (p.transpose || 0) === (project.transpose || 0));
        const part = theirs && (await db.allBy('parts', 'projectId', theirs.id)).find((p) => p.templatePartKey === partKey && p.frames > 0);
        const samples = part && (await db.getAudio(part.id));
        if (samples?.length) found.set(partKey, asVoice(`here:${part.takeId ?? part.id}`, alignedTake(samples, part), part.sampleRate));
    }
    return found;
}

/** Of `earlier`, those sent from another device (or cleared from this one), by part key. One that doesn't come is left out. */
export async function takesSent(project, earlier, fetchImpl = fetch) {
    const found = new Map();
    const parts = (await api.beta.parts.list()).data; // read again: a link lasts 15 minutes
    for (const { assignmentId, partKey } of earlier) {
        const sent = parts.find((p) => p.id === assignmentId)?.latestSubmission;
        if (!sent?.url || sent.templateVersion !== project.template.version) continue;
        try {
            const response = await fetchImpl(sent.url, { mode: 'cors', credentials: 'omit', cache: 'no-store' });
            if (!response.ok) throw new Error(`The take answered ${response.status}`);
            const buffer = await new OfflineAudioContext(1, 1, SENT_RATE).decodeAudioData(await response.arrayBuffer());
            found.set(partKey, asVoice(`sent:${sent.id}`, buffer.getChannelData(0), SENT_RATE));
        } catch (error) {
            console.warn('An earlier take did not load: its guide plays', partKey, error);
        }
    }
    return found;
}

/** A voice at the engine's rate, as every guide is kept (js/stores/session.js). */
export async function atRate(voice, sampleRate) {
    if (voice.sampleRate === sampleRate) return voice;
    const context = new OfflineAudioContext(1, Math.max(1, Math.ceil((voice.samples.length * sampleRate) / voice.sampleRate)), sampleRate);
    const buffer = context.createBuffer(1, voice.samples.length, voice.sampleRate);
    buffer.copyToChannel(voice.samples, 0);
    const source = new AudioBufferSourceNode(context, { buffer });
    source.connect(context.destination);
    source.start();
    return { ...voice, samples: (await context.startRendering()).getChannelData(0), sampleRate };
}
