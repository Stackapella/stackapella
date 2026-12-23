// A choir group's songs, from a singer's side (contract/api.md, "Choir groups"): the parts your
// directors have given you, across your groups, for Home's "Learn for your choir" band; and opening
// one, which goes back to your own copy of the song once you've begun it, on your part, rather than
// making a new copy at every tap.

import { api } from './api.js';
import { session as tabStorage } from './storage.js';
import * as db from './db.js';
import { loadTemplate } from './templates.js';
import { loadProjects, projects, saveProject, startFromTemplate, storedProject } from './stores/projects.js';

/** At most this many groups are opened for Home's band (a singer is rarely in more). */
const MOST_GROUPS = 4;

/**
 * The parts you've been given and haven't recorded yet, in the groups you sing in: newest given first.
 * Each is { groupId, groupName, templateId, title, partKey, status }. Empty for anyone in no group.
 */
export async function myGroupParts(meId, groups) {
    const singing = (groups ?? []).filter((g) => g.role === 'member' && g.songs > 0).slice(0, MOST_GROUPS);
    const shown = await Promise.all(singing.map((g) => api.groups.show(g.id).then((r) => r.data).catch((error) => {
        if (error?.code !== 'offline') console.warn('A choir group did not load', g.id, error);
        return null;
    })));
    return shown.filter(Boolean).flatMap((group) => {
        const me = group.members.find((m) => m.id === meId);
        // A song the server pauses for them (groups.show's `paused`) isn't one to open from Home: the group's page says why.
        const waiting = new Set(group.songs.filter((s) => s.paused).map((s) => s.templateId));
        return (me?.assignments ?? []).filter((a) => a.status !== 'recorded' && !waiting.has(a.templateId)).map((a) => ({
            groupId: group.id,
            groupName: group.name,
            templateId: a.templateId,
            title: group.songs.find((s) => s.templateId === a.templateId)?.title ?? a.templateId,
            partKey: a.partKey,
            status: a.status,
            rehearsal: group.rehearsal ?? null,
        }));
    });
}

/** Your own copy of a song: the newest project made from it that's yours alone (not a friend's, a lesson's, the beta's or an idea's). */
export const ownCopy = (templateId) => ownCopies(templateId)[0] ?? null;

/** All of the singer's own copies of a library song, the newest first. */
export function ownCopies(templateId) {
    return projects.list
        .filter((p) => p.template?.id === templateId && !p.shared && !p.course && !p.beta && !p.idea)
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

/** Whether two versions of a song sing the same, in their words' own time: every part's notes (or only `partKey`'s), and the chords under them. */
export function singsAs(a, b, partKey = null) {
    const music = (song) => JSON.stringify([
        song.key, song.timeSignature, partKey ? null : (song.chords ?? []).map(({ beat, root, quality, bass }) => [beat, root, quality, bass ?? null]),
        song.parts.filter((part) => !partKey || part.key === partKey).map((part) => [part.key, part.guide?.notes.map(({ beat, length, pitch }) => [beat, length, pitch])]),
    ]);
    return music(a) === music(b);
}

/**
 * Your copy to fly `template` in: the newest that sings it as `template` does. One made from an older version with other notes keeps them,
 * with what was sung on it, and is never sung on again as if it were the new one (Twinkle's version 2, 2026-12-23).
 */
export const copySinging = (template) => ownCopies(template.id).find((p) => p.template && !p.taste && (p.template.version === template.version || singsAs(p.template, template))) ?? null;

/**
 * Whether a copy is only an older flight of a song they now also have with its new notes, which its card says in a small word. Only when that's sure:
 * nothing but flights on it, no name of its own, and a copy of a newer version that sings it differently. In any doubt nothing is said.
 */
export function earlierVersion(project) {
    const song = project.template;
    if (!song?.version || !project.onlyFlights || project.taste || project.choir || project.title?.trim() !== song.title) return false;
    const copies = ownCopies(song.id);
    return copies.some((p) => p.id === project.id) && copies.some((p) => p.template.version > song.version && !p.taste && !singsAs(p.template, song));
}

/**
 * Opens a group's song (on your part, when you have one) and returns the project's id: your own copy
 * when there is one, else a new copy (no song limit since 2026-11-07: the free plan's limit is storage).
 */
export async function learnGroupSong({ templateId, partKey = null, status = 'none', template = null }) {
    if (!projects.loaded) await loadProjects();
    // A part given but not begun since: a copy from before isn't counted by the director's view, so a new one.
    const kept = partKey && status === 'none' ? null : ownCopy(templateId);
    if (kept) {
        if (partKey) {
            const project = await storedProject(kept.id);
            const slot = (await db.allBy('parts', 'projectId', kept.id)).find((p) => p.templatePartKey === partKey);
            if (project && slot && project.practice?.focus !== slot.id) await saveProject({ ...project, practice: { ...project.practice, focus: slot.id } });
        }
        fromGroup(kept.id);
        return kept.id;
    }
    const project = await startFromTemplate(template ?? (await loadTemplate(templateId)), { focusKey: partKey });
    fromGroup(project.id);
    return project.id;
}

/** This tab opened the song from a group: its first take is a group's (grp_sang, js/stores/session.js). */
export const fromGroup = (projectId) => tabStorage.set(`stackapella.fromGroup.${projectId}`, '1');
