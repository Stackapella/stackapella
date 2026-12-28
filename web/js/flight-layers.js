// Voices of your own over one another in Fly the Song (docs/fly-replay-plan.md, "Voices of your own"; Hillel, 2026-12-23: "sing along or sing harmony
// with their last take, at the end they can either keep or go back to just the past take"): the last kept flight is the one flown beside, as a
// friend's shared one is (flight-friend.js has the same shape). Each is a take on a part of the one project, and says what it was sung over, so
// nothing here is a second store: `part.flight.over`, `[{ part, take }]`, the first sung first.

import { api } from './api.js';
import * as db from './db.js';
import { ensemble } from './flight-beside.js';
import { FINE, unpackLine } from './flight-line.js';
import { musicUnder } from './flight-music.js';
import { chordsFor } from './flight-replay.js';
import { sungBy } from './flight-together.js';
import { ownCopies } from './group-songs.js';
import { loadProjects, projects, shelveTake } from './stores/projects.js';
import { clearTakeOf, dropPart, openSession, session, takeOf, updatePart, useTake } from './stores/session.js';

export const MOST = 4; // voices in one song (contract/api.md, `layer`)

const kept = (part) => !!part?.takeId && part.flight?.takeId === part.takeId;
/** A flight still there to be flown again: its take is the one it was, and it wasn't gone back from. */
const there = (part) => kept(part) && !part.flight.leaves;

/**
 * `part`'s flight and those it was sung over, the first sung first, without any that's gone or was sung again since. Empty when nothing left has rings:
 * one sung freely was sung to another.
 */
export function stackOf(part, parts) {
    if (!there(part)) return [];
    const under = (part.flight.over ?? []).map(({ part: id, take }) => parts.find((one) => one.id === id && one.takeId === take)).filter(there);
    const stack = [...under, part];
    return stack.some((one) => one.flight.part) ? stack : [];
}

/** What a flight sung over `stack` keeps of it. */
export const overOf = (stack) => stack.map((part) => ({ part: part.id, take: part.takeId }));

/** The song as `stack` was sung to it: the notes and tempo its project keeps, since the song may have others now (group-songs.js, copySinging). */
export function songOf(stack, template) {
    const project = projects.list.find(({ id }) => id === stack[0].projectId);
    return project?.template ? { ...project.template, tempo: project.bpm || project.template.tempo } : template;
}

/** How loud each of `count` voices is beside one alone: two as they are, more a little under, so together they never crowd. */
export const levelOf = (count) => Math.min(1, Math.sqrt(2 / count));

/** A comfortable note of the voice that sang a flight's `line` (MIDI): the middle of what was heard. Null when there was too little. */
export function middleOf(line) {
    const heard = [...line.heard].filter(Boolean).sort((a, b) => a - b);
    return heard.length < 60 ? null : heard[heard.length >> 1] / FINE;
}
/** The same of a flight as it's kept. */
export const noteOf = (flown) => middleOf(unpackLine(flown));

/** The parts of a stack as one picture has them: the one whose rings count first, the newest with any. */
export function inOrder(stack) {
    const first = stack.findLast((part) => part.flight.part);
    return [first, ...stack.filter((part) => part !== first)];
}

/** Every part of the singer's own copies of this song. The open one's as they are now: what was just sung is still on its way to the device's store. */
const partsOf = async (templateId) => (await Promise.all(ownCopies(templateId).map((project) => (session.project?.id === project.id ? session.parts : db.allBy('parts', 'projectId', project.id))))).flat();
/** Those with a flight to sing over, the last first: a new take is lined up by the project's own key. */
const newestFirst = (all) => {
    const inKey = ({ projectId, flight }) => projects.list.some((project) => project.id === projectId && (project.transpose ?? 0) === flight.shift);
    return all.filter((one) => there(one) && inKey(one)).sort((a, b) => (b.recordedAt ?? 0) - (a.recordedAt ?? 0));
};

/** The flights lastStack would find, only to be told of: nothing's opened, and one gone back from waits as it is. */
export async function stackToSee(templateId) {
    const all = await partsOf(templateId);
    for (const part of newestFirst(all)) {
        const stack = stackOf(part, all.filter((one) => one.projectId === part.projectId));
        if (stack.length) return stack;
    }
    return [];
}

/** The singer's last kept flight of this song on this device and what it was sung over, its project open; empty when there's none. One they went back from and left there is finished with first. */
export async function lastStack(templateId) {
    if (!projects.loaded) await loadProjects();
    const all = await partsOf(templateId);
    for (const part of all.filter((one) => kept(one) && one.flight.leaves)) {
        try {
            if (session.project?.id !== part.projectId) await openSession(part.projectId);
            await takeBack(session.parts.find((one) => one.id === part.id));
        } catch (error) {
            console.info('A voice gone back from waits for the next time', error?.message ?? error); // its link couldn't be stopped: offline
        }
    }
    for (const part of newestFirst(all)) {
        if (session.project?.id !== part.projectId) await openSession(part.projectId);
        const stack = stackOf(session.parts.find((one) => one.id === part.id), session.parts);
        if (stack.length) return stack;
    }
    return [];
}

/**
 * A stack met as a friend's flight is, to sing over or to watch beside the one of it that leads (`but`, flown and heard by whoever asks): their planes,
 * their voices, and the song's music under them (flight-music.js), or its chords.
 */
export function ownFlights(template, stack, { but = null } = {}) {
    const parts = inOrder(stack).filter((part, i) => !i || part !== but); // the first is what the others are drawn by, whoever flies it
    const met = ensemble(template, parts[0].flight.shift, parts.map((part) => part.flight));
    const from = parts[0] === but ? 1 : 0;
    const beside = parts.filter((part) => part !== but);
    const under = stack.filter((part) => part !== but);
    const by = levelOf(under.length + 1); // with the one that leads
    const heardOf = async (part) => ({ samples: takeOf(part) ?? (await db.getAudio(part.id)), sampleRate: part.sampleRate, at: part.offsetSeconds, by });
    let sounds = null;
    let music = null; // on the song's own beats, as they were all sung to it; the chords where it isn't ready
    let chords = null;
    return {
        ...met,
        own: true,
        stack: under,
        project: stack[0].projectId,
        name: null,
        song: template.id,
        part: parts[0].flight.part,
        tempo: template.tempo,
        country: parts[0].flight.land,
        planes: beside.length,
        order: beside.map((part) => under.indexOf(part)), // the first sung keeps its color, whoever leads
        by,
        note: noteOf(stack[0].flight),
        sungBy: sungBy(met.line),
        setOut: (lifts = met.lifts) => met.setOut(lifts, from),
        /** The last of them that sings a part, as it's heard. */
        voiceOf: (key) => heardOf(beside.findLast((part) => part.flight.part === key)),
        async voices(ctx) {
            sounds ??= Promise.all(beside.map(heardOf));
            music ??= await musicUnder(template, { course: met.course, octave: parts[0].flight.octave });
            if (music) return [...(await sounds), music];
            if (chords?.sampleRate !== ctx.sampleRate) chords = { samples: await chordsFor(template, met.course, ctx.sampleRate), sampleRate: ctx.sampleRate, under: true };
            return [...(await sounds), ...(chords.samples ? [chords] : [])];
        },
    };
}

/** What the slot a voice goes in had before any of this: a take to put back when it's gone back from, or null. Sung again over the same flights, it's what the one before it found. */
export function beforeIn(slot, over) {
    if (!slot?.takeId || !(slot.frames > 0)) return null;
    const again = kept(slot) && over.length > 0 && JSON.stringify(slot.flight.over ?? []) === JSON.stringify(over);
    return again ? slot.flight.before ?? null : slot.takeId;
}

/**
 * Gone back from: the newest voice taken off, and only it. Its part has what it had before (`flight.before`), or nothing; the take is kept where one
 * recorded over is, or goes with the part of its own that one sung freely has. Links that play it stop. Those under it are never touched.
 */
export async function takeBack(part) {
    const { before = null, links = [] } = part.flight ?? {};
    for (const id of links) {
        try {
            await api.harmonies.delete(id);
        } catch (error) {
            if (error?.code !== 'not_found') throw error; // stopped already
        }
    }
    if (part.unsaved) return void (await clearTakeOf(part)); // the one before it, or none, is there again
    if (before && (await useTake(part, before))) return;
    if (!part.templatePartKey) return void (await dropPart(part));
    await shelveTake(part.id);
    await clearTakeOf(part);
    updatePart(part, { flight: null, score: null, scoring: null });
}

/** Gone back from, or kept after all, while it's still being chosen: a reload knows it too. */
export const leaves = (part, going) => updatePart(part, { flight: { ...part.flight, leaves: going } });

/** A link that plays this voice, remembered with it, so going back stops it. */
export const linkedBy = (part, id) => updatePart(part, { flight: { ...part.flight, links: [...new Set([...(part.flight.links ?? []), id])] } });
