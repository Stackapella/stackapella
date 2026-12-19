// Someone who arrived at a song or part page (docs/first-song-plan.md, "People who don't fit the path"): that song is their
// song, in Sing, and once one part of it is kept it's the thread on Home: whose it is so far, and the next part. Pure, for
// the tests; js/song-thread.js decides whether it leads.

import { nextPart } from './next-part.js';
import { partsFor, templatePartName } from './templates.js';
import { PART_COLORS } from './theme.js';

const MOST = 8; // parts the card's bars can show

/** A part's lowest and highest note as written, or null. */
function rangeOf(part) {
    const pitches = (part.guide?.notes ?? []).map((n) => n.pitch).filter(Number.isFinite);
    return pitches.length ? { low: Math.min(...pitches), high: Math.max(...pitches) } : null;
}

/**
 * The song with the id `id` among `list` (stores/projects.js), with at least one of its parts theirs: `{ id, project, title,
 * parts, sung, next, at }`, as the first song's thread has them (`parts`: `[{ key, name, color }]`, the song's order; `next` null once
 * every part is sung; `at`: when the last was). Null with none kept, a guest's first phrase only, or a song of one part.
 *
 * `came` (part1's arm b, docs/part1-test-plan.md): `{ part, picked }`, the part a link brought them for. Then the song counts
 * with nothing sung yet (`at` its project's start), and that part is next until it's theirs; the result says `came` too.
 */
export function arrivedSong(id, list, range = null, came = null) {
    if (!id) return null;
    const mine = list.filter((p) => p.template?.id === id && (p.yourParts?.length || came) && !p.course && !p.beta && !p.idea && !p.shared && !p.choir && !p.readOnly && !p.taste);
    const when = (x) => (came ? x.sungAt || x.createdAt || 0 : x.sungAt ?? 0); // with nothing sung, the copy started last
    const p = mine.sort((a, b) => when(b) - when(a))[0];
    const parts = p ? partsFor(p.template, p.singers || undefined).filter((x) => x.kind !== 'instrument') : [];
    const sung = parts.map((x) => x.key).filter((key) => p.yourParts?.includes(key));
    const theirs = came && parts.some((x) => x.key === came.part) ? came : null;
    if (parts.length < 2 || parts.length > MOST || (!sung.length && !theirs)) return null;
    const next = theirs && !sung.includes(theirs.part) ? { key: theirs.part } : nextPart({ parts: parts.map((x) => ({ key: x.key, range: rangeOf(x) })), sung, range, transpose: p.transpose ?? 0 });
    return {
        id,
        project: p.id,
        title: p.title?.trim() || p.template.title,
        parts: parts.map((x) => ({ key: x.key, name: templatePartName(x), color: PART_COLORS[p.template.parts.indexOf(x) % PART_COLORS.length] })),
        sung,
        next: next?.key ?? null,
        at: p.sungAt || (theirs ? p.createdAt ?? 0 : 0),
        ...(theirs ? { came: { part: theirs.part, picked: !!theirs.picked } } : {}),
    };
}
