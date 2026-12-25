// Said once on a device, as the one look came in (docs/one-look-ux.md, section 6). To someone who already had stars and had never
// been shown them: at the end of their next lesson, that stars and badges are here, with the way to turn them off. To someone who had
// game mode on: on Home, that its look has gone and nothing they earned has. A newcomer gets neither.

import { local } from './storage.js';
import { hadArcade, rewardsChosen, rewards } from './stores/appearance.js';

const STARS = 'stackapella.newHere'; // 'due', then 'done'
const RETIRED = 'stackapella.arcadeRetired';

/** The free course's and every other course's stars, added up, and the badges earned. */
export function earned(progress) {
    const lessons = [progress?.lessons ?? {}, ...Object.values(progress?.courses ?? {}).map((c) => c?.lessons ?? {})];
    return { stars: lessons.flatMap((all) => Object.values(all)).reduce((sum, l) => sum + (l?.stars ?? 0), 0), badges: Object.keys(progress?.badges ?? {}).length };
}

/** As a device's progress is first read with this version: whether the line is owed. Decided once, so a newcomer's own first stars never count. */
export function readStars(progress) {
    if (!local.get(STARS)) local.set(STARS, earned(progress).stars > 0 ? 'due' : 'done');
}

/** Whether this lesson's end says it: owed, stars and badges on, never chosen here, and not to someone game mode showed them to. */
export const newHereDue = () => local.get(STARS) === 'due' && rewards() && !rewardsChosen() && !hadArcade();
export const newHereSaid = () => local.set(STARS, 'done');

/** Whether Home says the arcade look has gone. */
export const retiredDue = () => hadArcade() && !local.get(RETIRED);
export const retiredSeen = () => local.set(RETIRED, '1');
