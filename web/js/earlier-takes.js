// The singer's own earlier parts, heard while they record the next (Hillel, 2026-12-22, from a singer: "easier to sing
// well when I can adjust myself to a voice that already exists"). Their latest take of any other part of the same song,
// version and key plays in the studio's beta mode in that part's place, as its guide would: from this device when it's
// here, sent or not, else the one they sent, by the short-lived link My parts gives its own singer. It's only ever played
// as a guide: what's recorded is the mic's, so it's never in the new take's file or its score. Nothing fetched is kept.
//
// Where they have none, another singer we asked for the same song in the same key is heard, once that take is accepted
// (Hillel, 2026-12-22; the server decides whose: `others` in beta.parts.list). Read each time the part is opened.

import { api } from './api.js';
import { alignedTake } from './beta-outbox.js';
import * as db from './db.js';
import { guideGain, peakDbfs, rmsDbfs } from './levels.js';
import { fetchFile } from './silence.js';

const SENT_RATE = 48000; // a sent take is decoded at this, whatever it was recorded at

/** The same key, whichever octave it was asked for in: F sharp is six half steps up, or six down. */
const sameKey = (a, b) => ((a ?? 0) - (b ?? 0)) % 12 === 0;

/**
 * The other parts asked of this singer in the same song, version and key as `part`: `[{ assignmentId, partKey }]`, those
 * in the very same octave first (of a part asked for in both, the first with a take is heard).
 */
export function earlierParts(part, parts) {
    const away = (p) => ((p.transpose ?? 0) === (part.transpose ?? 0) ? 0 : 1);
    return (parts ?? [])
        .filter((p) => p.template && p.partKey !== part.partKey && p.template.id === part.template.id && p.template.version === part.template.version && sameKey(p.transpose, part.transpose))
        .sort((a, b) => away(a) - away(b))
        .map((p) => ({ assignmentId: p.id, partKey: p.partKey }));
}

/** Another singer's takes to be heard with `part`, less the parts this singer has a take of (`own`: their keys). */
export function othersWith(part, own = []) {
    return (part?.others ?? []).filter((o) => o.partKey !== part.partKey && !own.includes(o.partKey));
}

/** A take from the song's start, at the level a guide plays at: `{ id, kind, samples, sampleRate, offsetSeconds }`. */
function asVoice(id, samples, sampleRate, kind = 'own') {
    const gain = guideGain(rmsDbfs(samples), 0, peakDbfs(samples));
    return { id, kind, samples: samples.map((s) => s * gain), sampleRate, offsetSeconds: 0 }; // a copy: the take itself is never changed
}

/** Those with a take on this device, by part key. */
export async function takesHere(project) {
    const found = new Map();
    const earlier = project.beta?.earlier ?? [];
    if (!earlier.length) return found;
    const projects = await db.all('projects');
    for (const { assignmentId, partKey } of earlier) {
        if (found.has(partKey)) continue;
        const theirs = projects.find((p) => p.id !== project.id && p.beta?.assignmentId === assignmentId && p.template?.version === project.template.version && sameKey(p.transpose, project.transpose));
        const part = theirs && (await db.allBy('parts', 'projectId', theirs.id)).find((p) => p.templatePartKey === partKey && p.frames > 0);
        const samples = part && (await db.getAudio(part.id));
        if (samples?.length) found.set(partKey, asVoice(`here:${part.takeId ?? part.id}`, alignedTake(samples, part), part.sampleRate));
    }
    return found;
}

/** A take from its link, decoded. */
async function fetched(url, fetchImpl) {
    const response = await fetchImpl(url, { mode: 'cors', credentials: 'omit', cache: 'no-store' });
    if (!response.ok) throw new Error(`The take answered ${response.status}`);
    return (await new OfflineAudioContext(1, 1, SENT_RATE).decodeAudioData(await response.arrayBuffer())).getChannelData(0);
}

/**
 * By part key: of `earlier`, those sent from another device (or cleared from this one); then, for the parts with no take
 * of their own (`here`: the ones on this device), another singer's accepted one. One that doesn't come is left out.
 */
export async function takesSent(project, earlier, { here = new Map(), fetchImpl = fetchFile } = {}) {
    const found = new Map();
    const parts = (await api.beta.parts.list()).data; // read again: a link lasts 15 minutes, and one may be accepted since
    const load = async (partKey, id, url, kind) => {
        try {
            found.set(partKey, asVoice(id, await fetched(url, fetchImpl), SENT_RATE, kind));
        } catch (error) {
            console.warn('An earlier take did not load: its guide plays', partKey, error);
        }
    };
    for (const { assignmentId, partKey } of earlier) {
        if (found.has(partKey)) continue;
        const sent = parts.find((p) => p.id === assignmentId)?.latestSubmission;
        if (sent?.url && sent.templateVersion === project.template.version) await load(partKey, `sent:${sent.id}`, sent.url, 'own');
    }
    const mine = parts.find((p) => p.id === project.beta.assignmentId);
    if (mine?.template?.version !== project.template.version || (mine.transpose ?? 0) !== (project.transpose || 0)) return found;
    for (const other of othersWith(mine, [...here.keys(), ...found.keys()])) await load(other.partKey, `other:${other.id}`, other.url, 'other');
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
