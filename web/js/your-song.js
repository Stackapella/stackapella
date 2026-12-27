// Your first song, one part a day (docs/first-song-plan.md): the first line of Amazing Grace in the singer's own key, its
// four parts sung one at a time over their own voice. This is what's kept: one ordinary song on the device, made by the first
// part, its parts marked by which they are. A song's own fields go to the account in its settings (js/sync.js projectBody,
// partBody), so the thread follows the singer to another device and a guest's moves into their account like any song.
// Off until the launch (js/your-song-on.js).

import * as db from './db.js';
import { notTheirs } from './choir-take-state.js';
import { FRAMES_PER_PEAK, peaks } from './dsp.js';
import { t, tk } from './i18n.js';
import { account } from './stores/account.js';
import { createProject, savePart, saveProject } from './stores/projects.js';
import { PART_COLORS } from './theme.js';
import { keyName } from './song-key.js';
import { LINE, LINE_SECONDS, PARTS } from './your-song-parts.js';

export { YOUR_SONG, yourSongOn } from './your-song-on.js';

export { LINE, LINE_SECONDS, PARTS } from './your-song-parts.js';
export const PART_NAMES = { held: tk('yourSong.part.held'), tune: tk('yourSong.part.tune'), low: tk('yourSong.part.low'), high: tk('yourSong.part.high') };
const MARK = 'first-song'; // the song's `fromLesson`
const TITLE = 'Amazing Grace'; // i18n-ignore: the song's name, the same in every language
const FADE_SECONDS = 0.02; // at a cut's ends, so it never clicks

/**
 * The line's own nine seconds of a take whose beat 0 of the line falls at `fromBeat` (a part lesson hears the line first, so
 * its turn starts later): silence past a short take's end, and a moment's fade at each cut.
 */
export function lineOf({ samples, sampleRate }, fromBeat = 0) {
    const frames = Math.round(LINE_SECONDS * sampleRate);
    const from = Math.round(((fromBeat * 60) / LINE.bpm) * sampleRate);
    const out = new Float32Array(frames);
    out.set(samples.subarray(from, Math.min(samples.length, from + frames)));
    const fade = Math.round(FADE_SECONDS * sampleRate);
    for (let i = 0; i < fade; i++) {
        out[i] *= i / fade;
        out[frames - 1 - i] *= i / fade;
    }
    return { samples: out, sampleRate };
}

/** A song's parts of the line on this device, by which part: a part with no take (or not one of ours) isn't there. */
async function partsOf(songId) {
    const parts = (await db.allBy('parts', 'projectId', songId)).filter((p) => PARTS.includes(p.yourSong) && p.frames > 0);
    return Object.fromEntries(parts.map((p) => [p.yourSong, p]));
}

/** The song on this device with its parts, or null. Two (a guest's, then the account's) are the one with more parts, else the older. */
async function kept() {
    const songs = (await db.all('projects')).filter((p) => p.fromLesson === MARK && Number.isInteger(p.yourSong?.home) && !p.binnedAt && !p.shared && !notTheirs(p, account.me?.id));
    const found = await Promise.all(songs.map(async (song) => ({ song, parts: await partsOf(song.id) })));
    return found.sort((a, b) => Object.keys(b.parts).length - Object.keys(a.parts).length || a.song.createdAt - b.song.createdAt)[0] ?? null;
}

/**
 * Where they are: `song` (its id), `home` (the key: the singer's note, a whole MIDI number), `sung` (the parts with a take),
 * `next` (the first without one; null once all four are theirs) and `at` (when the last was sung). Null before the first part.
 */
export async function yourSong() {
    const here = await kept();
    const sung = PARTS.filter((part) => here?.parts[part]);
    if (!sung.length) return null;
    return { song: here.song.id, home: here.song.yourSong.home, sung, next: PARTS.find((part) => !sung.includes(part)) ?? null, at: Math.max(...sung.map((part) => here.parts[part].recordedAt ?? 0)) };
}

/** The takes to sing over and to hear together, in order: `[{ part, samples, sampleRate }]`, each from the line's beat 0. */
export async function yourTakes() {
    const here = await kept();
    const takes = await Promise.all(PARTS.map(async (part) => ({ part, samples: here?.parts[part] ? await db.getAudio(here.parts[part].id) : null, sampleRate: here?.parts[part]?.sampleRate })));
    return takes.filter((take) => take.samples?.length);
}

const newSong = (home) =>
    createProject({ title: TITLE, bpm: LINE.bpm, key: keyName({ tonic: home, mode: 'major' }), timeSignature: LINE.time, countInBars: 1, metronome: false, fromLesson: MARK, yourSong: { home } });

let last = Promise.resolve(); // one at a time: two parts kept at once would each make a song

/**
 * Keeps `part` ('held', 'tune', 'low' or 'high'): `take` is `{ samples, sampleRate }` with frame 0 on the line's beat 0
 * (lineOf cuts one). The first part makes the song, in the key `home`. Sung again, it replaces the take (the old one stays
 * among the part's kept takes).
 *   - `made`: built from a held note, not sung through. It never replaces a sung one, but when the key moves.
 *   - `home`: the key, a whole MIDI number. It's fixed once a part is kept: another is refused, unless `move` (Too low? Move
 *     it up, with the held note sung again). Moving it with more sung starts a new song, so no take in the old key is lost.
 * Resolves with yourSong(), or null when it was refused.
 */
export function keepPart(part, take, options = {}) {
    const keeping = last.then(() => keep(part, take, options));
    last = keeping.catch(() => {}); // a failed one never holds up the next; its caller is told
    return keeping;
}

async function keep(part, { samples, sampleRate }, { home = null, made = false, move = false }) {
    if (!PARTS.includes(part)) throw new Error(`No part called ${part}`);
    if (!samples?.length) throw new Error('No take to keep');
    let here = await kept();
    if (!here && !Number.isInteger(home)) throw new Error('The first part needs the key');
    const moved = !!here && Number.isInteger(home) && home !== here.song.yourSong.home;
    if (moved && !(move && part === 'held')) return null;
    if (made && !moved && here?.parts[part] && !here.parts[part].made) return null;
    if (moved && Object.keys(here.parts).some((p) => p !== 'held')) {
        await saveProject({ ...here.song, fromLesson: null }); // theirs still, an ordinary song
        here = null;
    } else if (moved) await saveProject({ ...here.song, yourSong: { home }, key: keyName({ tonic: home, mode: 'major' }) });
    const song = here?.song ?? (await newSong(home));
    const order = PARTS.indexOf(part);
    const now = Date.now();
    await savePart({
        id: here?.parts[part]?.id ?? crypto.randomUUID(),
        projectId: song.id,
        ...(here?.parts[part] ?? { name: t(PART_NAMES[part]), color: PART_COLORS[order % PART_COLORS.length], order, volume: 1, pan: 0, muted: false, solo: false, createdAt: now }),
        yourSong: part,
        made,
        offsetSeconds: 0,
        nudgeSeconds: 0,
        trimStartFrames: 0,
        trimEndFrames: 0,
        recordedAt: now,
        score: null,
        sampleRate,
        frames: samples.length,
        framesPerPeak: FRAMES_PER_PEAK,
        peaks: peaks(samples, FRAMES_PER_PEAK),
    }, samples);
    return yourSong();
}
