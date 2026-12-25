// The wonders the worlds already have (index.js draws them), met now and then in a country not their own (docs/fly-worlds-plan.md, "Moments").
// Pure: the same table as rare-sky.js and rare-guests.js, with `house` where those have a drawing of their own (moments.js). In books/,
// `lead` and `lasts` are the best of each, which has the stage to itself: it comes and goes in its own time either side.

export const MOMENTS = {
    starlings: { house: true, best: 7 },
    rainbow: { house: true, best: 3.5 },
    meteors: { house: true, best: 4 },
    butterflies: { house: true },
    fireflies: { house: true },
    halo: { house: true },
    // The northern lights (../northern.js) as a gift, before every flight had them (books/4.js): over any night but the winter's, the highlands' and the prairie's (books/3.js). At their grandest after the last note, so the morning waits for them (`waits`, in seconds); and that's what the
    // flight is remembered by: `after`, counted from the first light, they're whole over the valley and the plane is on its way in under them.
    northern: { house: true, waits: 4, after: -0.2 },
};
