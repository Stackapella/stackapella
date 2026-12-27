// An AI choir's take on this device, sung and not yet sent (Hillel, 2026-12-08: "nothing happens until they tap"): it waits
// in the project made only for it, and it's whoever sang it's. It never goes up to the account as a song does (only Make my
// choir sends it), nobody else signed in here sees, hears or sends it, signing out leaves it for when they're back, and
// Delete everything and deleting the account clear it.

/** A project made only for a choir take: an own choir's, or a friend's they're joining. */
export const isChoirTake = (project) => !!project?.choir && !project.choir.requestId;

/**
 * One that says whose it is (every take sung since 2026-12-08). An older one is left just as it was: saved to its account as
 * a song is, never called waiting, never sung over or removed for another.
 */
export const keptTake = (project) => isChoirTake(project) && project.choir.whose != null;

/** Someone else's take: sung by another account. */
export const otherSingersTake = (project, me) => keptTake(project) && project.choir.whose !== (me ?? null);

/** Whose a deleted account's songs are that were all saved, with that account's id no longer one of anyone's (js/sync.js, waitHere): they show while no one is signed in. */
export const DELETED = 'deleted-account';

/**
 * Not for `me` to see here, whoever is signed in: another singer's take for a choir, or another account's song, until it's out of the way (js/sync.js,
 * carryAway). One on its way (`awayFor`) shows to no one, its own account neither until it's all back.
 */
export const notTheirs = (project, me) => otherSingersTake(project, me) || !!project.awayFor || (!!me && !!project.accountId && project.accountId !== me);

/** The take waiting for a song's choir, of the projects listed here (stores/projects.js, which leaves others' out), or null. */
export const waitingTake = (projects, templateId = null) => projects.find((p) => keptTake(p) && p.choir.forTemplateId && (!templateId || p.choir.forTemplateId === templateId) && p.recordedCount > 0 && !p.deleted) ?? null;
