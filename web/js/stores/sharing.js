// Sharing a harmony (contract/api.md "Sharing: harmonies, videos and reports"): the project goes to
// the account first (the server needs it), then the mix, rendered on the device, goes up as a WAV;
// the server makes the link's audio, waveform and card. Share as a video asks the server to render
// a vertical MP4 of a section. Progress is read every couple of seconds (a timer for reading, never
// for audio).

import { api, serverReachable, uploadTo } from '../api.js';
import * as db from '../db.js';
import { encodeWav } from '../wav.js';
import { aiMark } from '../ai-mark.js';
import { session, shareMix } from './session.js';
import { cloud, syncNow } from './cloud.js';
import { count, tried } from '../usage.js';
import { first } from '../funnel.js';
import { videoSection } from '../share.js';

const POLL_MS = 2000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** The part of the open song its video is made of (the chorus, or the start), for a mix this long. */
export const sectionOf = (mixSeconds) => videoSection({ mixSeconds, sections: session.project.template?.sections ?? [], beatSeconds: session.project.template ? 60 / session.project.bpm : 0 });

/** What the last share's mix held ({ harmonyId, tracks }), for the grid video's preview: this page's memory only. */
export let lastShared = null;

/** The project as the account has it (its outbox sent first); false when it isn't there (offline, or past the plan). */
async function inAccount(projectId) {
    await syncNow();
    const project = await db.get('projects', projectId);
    return !!project && project.version > 0 && !project.notSaved;
}

/**
 * Shares the open project's mix: `{ title, visibility, partId, room }`; for a flight of Fly the Song, `flight` makes the mix
 * and says how it was flown (`{ mix(), data }`, flight-share.js). `onStep(step)` hears 'saving', 'mixing', 'sending', 'processing'. Resolves with the harmony once it's ready.
 */
// The last share's change id, by what was asked: a retry of the same choices answers the same
// harmony on the server, never a second one.
let last = null;

export async function shareProject({ title, visibility = 'unlisted', partId = null, room = 'small', replaces = null, flight = null, sungBy = '' }, onStep = () => {}) {
    const projectId = session.project.id;
    onStep('saving');
    // Sharing sends the mix: offline it says so, not that the song isn't saved (it may well be).
    if (!navigator.onLine) throw Object.assign(new Error('Offline'), { code: 'offline' });
    if (!(await inAccount(projectId))) {
        // The account out of reach: that's the reason, not the song (it may be saved already).
        const reachable = !cloud.offline && (await serverReachable());
        if (!reachable) throw Object.assign(new Error('Offline'), { code: 'offline' });
        throw Object.assign(new Error('The project is not in the account'), { code: 'project_missing' });
    }
    onStep('mixing');
    const mix = flight ? await flight.mix() : await shareMix({ room, partId, pitchOf: sectionOf });
    // A mix an AI voice sings in is marked inside the file (EU AI Act Article 50; auth.config's wording, js/ai-mark.js), as
    // the export marks it; a mix of real voices only carries nothing.
    const wav = encodeWav(mix.channels, mix.sampleRate, { aiMark: mix.ai ? aiMark() : null });
    onStep('sending');
    const sha256 = hex(await crypto.subtle.digest('SHA-256', await wav.arrayBuffer()));
    const asked = JSON.stringify({ projectId, partId, title: title.trim(), visibility, sha256, replaces, ...(flight ? { sungBy } : {}) });
    if (last?.asked !== asked) last = { asked, changeId: crypto.randomUUID() };
    const body = {
        changeId: last.changeId,
        projectId,
        partId,
        title: title.trim().slice(0, 120),
        visibility,
        sampleRate: mix.sampleRate,
        channels: mix.channels.length,
        frames: mix.channels[0].length,
        bytes: wav.size,
        sha256,
        beatZeroSeconds: mix.beatZeroSeconds,
        guides: mix.guides,
        // Parts made from the singer's own singing (Hear yourself as a choir): credited as AI on the share page.
        ...(mix.choirParts?.length ? { choirParts: mix.choirParts } : {}),
        // Their own whole-song take as the lead (You + choir): the server takes the share down if the take is deleted.
        ...(session.project.choir?.lead ? { realVoice: ['take'] } : {}),
        tracks: mix.tracks,
        ...(flight ? { flight: flight.data, sungBy: sungBy.slice(0, 80) } : {}), // the name on this link alone; empty is the account's
        // Update that link (Hillel's bug, 2026-11-22: a link used again kept its old mix): the same share, the mix as heard now.
        ...(replaces ? { replaces } : {}),
    };
    // A take just sent is still being processed on the server for a moment: wait for it (a minute at most).
    const create = async () => {
        for (let i = 0; ; i++) {
            try {
                const created = await api.harmonies.create(body);
                if (body.choirParts) count('own_choir_shared'); // a choir in a voice like theirs, shared (labelled AI)
                return created;
            } catch (error) {
                // A server older than this page doesn't know the stars its end card gave, or how open a flight's rings were: shared without them, never lost.
                const newer = ['won', 'open'].find((field) => field in (body.flight ?? {}));
                if (error?.code === 'validation_failed' && error.errors?.flight && newer) {
                    const { [newer]: unknown, ...flown } = body.flight;
                    console.info(`The server does not take a flight's ${newer}`, unknown);
                    body.flight = flown;
                    continue;
                }
                if (error?.code !== 'no_takes' || i >= 20) throw error;
                await wait(3000);
                await syncNow();
            }
        }
    };
    const { data: created, upload } = await create();
    if (upload) await uploadTo(upload, wav);
    let harmony;
    try {
        harmony = (await api.harmonies.complete(created.id)).data;
    } catch (error) {
        // The file didn't arrive whole: the same change again gives a fresh upload, sent once more.
        if (error?.code !== 'upload_incomplete' && error?.code !== 'upload_mismatch') throw error;
        const again = await create();
        if (again.upload) await uploadTo(again.upload, wav);
        harmony = (await api.harmonies.complete(created.id)).data;
    }
    count('share_created');
    first('f_share'); // the funnel: this device's first share
    tried('share'); // breadth
    onStep('processing');
    for (let i = 0; i < 90 && harmony.status !== 'ready' && harmony.status !== 'failed'; i++) {
        await wait(POLL_MS);
        harmony = (await api.harmonies.show(created.id)).data;
    }
    if (harmony.status === 'failed') throw Object.assign(new Error('The mix could not be processed'), { code: 'harmony_failed', failure: harmony.failure });
    last = null; // done: the next share is a new one
    lastShared = { harmonyId: harmony.id, tracks: mix.tracks };
    return harmony; // still 'processing' after three minutes: the sheet says it's on its way
}

/** This project's harmonies (already shared), newest first. */
export async function sharedFrom(projectId) {
    return (await api.harmonies.list({ projectId })).data;
}

/**
 * Share as a video: `{ startSeconds, endSeconds, look, words, layout }`, and a grid's `quality` and `mark`. A private harmony is made unlisted
 * first when `makeUnlisted` (the person agreed). Resolves with the ready video (its `url`).
 */
export async function makeVideo(harmony, choices, { makeUnlisted = false, onProgress = () => {} } = {}) {
    if (harmony.visibility === 'private' && makeUnlisted) await api.harmonies.update(harmony.id, { visibility: 'unlisted' });
    let video = (await api.videos.create(harmony.id, choices)).data;
    for (let i = 0; i < 1800 && ['queued', 'rendering'].includes(video.status); i++) {
        onProgress(video);
        await wait(POLL_MS);
        video = (await api.videos.show(video.id)).data;
    }
    if (video.status !== 'ready') throw Object.assign(new Error('The video was not made'), { code: video.status === 'failed' ? video.failure ?? 'render_error' : 'timed_out' });
    return video;
}
