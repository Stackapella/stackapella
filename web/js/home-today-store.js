// What Home shares with its Today line (the whole-app UX review's item 14, js/home-today.js
// onePick): `nextUp`, Home's next part of a song ({ projectId, key, name, fits, title }) for the line to pick, and `pick`,
// the line's case as shown, so Home's workout band shows only when the workout is the day's pick.

import { reactive } from 'vue';

export const homeToday = reactive({ nextUp: null, pick: null });
