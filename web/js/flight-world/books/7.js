// The seventh book of chances: what a flight numbered from 6 * 2^32 is chosen from (books.js; docs/fly-worlds-plan.md, "Once flights are shared"). The sixth one, and four songs whose genres
// can't say where they belong: without their names here, two hymns would have the valley, and two American songs the prairie.
//
// NEVER EDIT THIS FILE once a flight numbered in it can be shared, nor those before it: write the next book. tests/flight-books.test.js fails if this one changes.

import sixth from './6.js';

export default {
    ...sixth,
    songs: {
        ...sixth.songs,
        'crown-him-with-many-crowns': 'sea', // its own painting is a sunrise over the sea
        'guide-me-o-thou-great-redeemer': 'river', // "the crystal fountain, whence the healing stream" and "the verge of Jordan"
        'battle-hymn-of-the-republic': 'river', // its own painting is the Potomac by moonlight: land and light alone, nothing built, and its night on the water
        'america-the-beautiful': 'mountains', // "for purple mountain majesties": its first lines came at the top of one
    },
};
