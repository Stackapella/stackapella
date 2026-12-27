// The eighth book of chances: what a flight numbered from 7 * 2^32 is chosen from (books.js; docs/fly-worlds-plan.md, "Once flights are shared"). The seventh one, and a wonder of its own
// for the valley, the only world without one; and where things are stood, and which of its notes calls the greatest of the sky.
//
// `whole`: a great moment of the sky is all of it in the picture, clear of the rings, the plane and the song's own tall place; and nothing with legs stands so near that the picture's foot cuts it.
// `open`: of all the notes that may call it, it takes one with the lowest tune about it, so there's sky enough over the plane and the words for all of it (moments.js).
//
// NEVER EDIT THIS FILE once a flight numbered in it can be shared, nor those before it: write the next book. tests/flight-books.test.js fails if this one changes.

import seventh from './7.js';

const OPEN = ['eclipse', 'starwhale', 'harvestmoon', 'ringedworld'];

export default {
    ...seventh, whole: true,
    wonders: { ...seventh.wonders, valley: [['lifting', 0.42]] }, // the mist gets up off the river, all of it, and goes away in the light
    spans: { ...seventh.spans, lifting: [6, 11] },
    moments: { ...seventh.moments, ...Object.fromEntries(OPEN.map((name) => [name, { ...seventh.moments[name], open: true }])) },
};
