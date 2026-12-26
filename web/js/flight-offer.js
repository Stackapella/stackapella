// What Home's Fly the Song card offers someone who has flown (components/fly-card.js; docs/kite-game-plan.md, "The way in"): the harmony to sing with
// their last flight, as the game's own start card offers it there (views/kite.js meetOwn), so the card names the part they'll find. Read
// only: nothing is opened, played or finished with. Loaded only on a device with a flight of its own.

import { inOrder, MOST, noteOf, songOf, stackToSee } from './flight-layers.js';
import { partToFollow } from './flight-parts.js';
import { comesIn } from './flight-round.js';
import { flownTitle, partsToFly } from './flight-songs.js';
import { tuneOf } from './kite-game.js';
import { layerLimitReached } from './stores/plan.js';
import { templatePartName } from './templates.js';

/**
 * The song flown last of `list` (stores/projects.js, `flownAt`), while its take is still here: `{ song, title, part, round }`, `part` as the app names it.
 * Null when there's nothing to add: the take is gone, every part is sung, or another voice takes Plus.
 */
export async function harmonyOffer(list, range) {
    const last = list.filter((project) => project.flownAt && project.template?.id).sort((a, b) => b.flownAt - a.flownAt)[0];
    if (!last) return null;
    const stack = await stackToSee(last.template.id);
    if (!stack.length || stack.length >= MOST || layerLimitReached(stack.length)) return null;
    const template = songOf(stack, last.template);
    const sung = inOrder(stack).filter((part, i) => !i || part.flight.part).map((part) => part.flight.part ?? tuneOf(template).key);
    const left = partsToFly(template).map((part) => part.key).filter((key) => !sung.includes(key));
    const next = comesIn(template, sung);
    const round = left.includes(next);
    const taken = template.parts.map((part) => part.key).filter((key) => !left.includes(key));
    const key = round ? next : partToFollow(template, { shift: inOrder(stack)[0].flight.shift, sung: noteOf(stack[0].flight), range, taken })?.part;
    if (!key) return null;
    return { song: template.id, title: flownTitle(template), part: templatePartName(template.parts.find((part) => part.key === key)), round };
}
