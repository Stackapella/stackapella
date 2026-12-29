// Rare moments in the sky and the light (docs/fly-worlds-plan.md, "Moments"): what each looks like, pure; when, where
// and how likely it is, in books/. Each drawing is a file of its own.

const night = () => import('./rare-sky-night.js');
const moon = () => import('./rare-sky-moon.js');
const cloud = () => import('./rare-sky-cloud.js');
const bow = () => import('./rare-sky-bow.js');
const deep = () => import('./rare-sky-deep.js');
const high = () => import('./rare-sky-high.js');
const sun = () => import('./rare-sky-sun.js');

export const MOMENTS = {
    // One star falls, gently, on the song's highest note: the surprise of any clear night, and of Twinkle's most of all.
    star: { still: 0.5, draw: () => night().then((m) => m.star) },
    // A great comet over the mountains, there for the rest of the night.
    comet: { still: 2, draw: () => night().then((m) => m.comet) },
    // A fireball that crosses the whole valley, slowly.
    grazer: { still: 0.4, draw: () => night().then((m) => m.grazer) },
    // The Milky Way brightens till the river is full of it. Not in the world whose night has a great one already.
    milkyway: { still: 2, best: 2.5, draw: () => night().then((m) => m.milkyway) },
    // A harvest moon comes up out of the hills on a long note.
    harvestmoon: { still: 6, best: 4, draw: () => moon().then((m) => m.harvest) },
    // The young moon and the evening star follow the sun down.
    youngmoon: { still: 1, draw: () => moon().then((m) => m.young) },
    // A ring of ice light round the moon.
    moonring: { still: 2, draw: () => moon().then((m) => m.ring) },
    // The moon crosses the sun at the end of the afternoon.
    eclipse: { still: 2, draw: () => sun().then((m) => m.eclipse) },
    // A pillar of rose before the sunrise, and two false suns beside it after.
    dawnfire: { still: 9, best: 7, draw: () => sun().then((m) => m.dawnfire) },
    // The last bead of the sun turns green on a far, level horizon.
    greenflash: { still: 0.6, draw: () => sun().then((m) => m.green) },
    // Two rainbows after a shower, with a foot that walks away.
    doublebow: { still: 1.5, draw: () => bow().then((m) => m.rainbows) },
    // The moon's own bow, all but white.
    moonbow: { still: 2, draw: () => bow().then((m) => m.moonbow) },
    // Silver silk, high in a summer dusk.
    silk: { still: 2.5, draw: () => cloud().then((m) => m.silk) },
    // An afternoon cloud that is, for a few seconds, something else.
    cloudshape: { still: 1.5, draw: () => cloud().then((m) => m.shape) },
    // From one falling star to a shower of them, out of one place in the sky.
    starshower: { still: 1.8, draw: () => deep().then((m) => m.shower) },
    // And once, a storm of them.
    starstorm: { still: 2, draw: () => deep().then((m) => m.storm) },
    // Every star comes down as slowly as snow.
    starsnow: { still: 2, best: 2.5, draw: () => deep().then((m) => m.snow) },
    // A great wheel of stars over the hills, for the rest of the night.
    starwheel: { still: 3, draw: () => deep().then((m) => m.wheel) },
    // A whale made of stars.
    starwhale: { still: 1.4, best: 0.6, draw: () => deep().then((m) => m.whale) },
    // Another world, with rings, comes up over the edge of this one.
    ringedworld: { still: 4, draw: () => deep().then((m) => m.ringed) },
    // A moon in the water, and none in the sky: only where the night has wide water, or a bank cuts into her.
    watermoon: { still: 2, draw: () => deep().then((m) => m.drowned) },
    // A sun as large as it feels.
    greatsun: { still: 1.5, best: 1, draw: () => high().then((m) => m.greatsun) },
    // A sky of mother-of-pearl.
    pearlsky: { still: 2, draw: () => high().then((m) => m.pearl) },
    // A storm far off, lit from inside.
    stormtower: { still: 1.6, draw: () => high().then((m) => m.tower) },
    // The northern lights come down and close round the way (../tube-way.js).
    lighttube: { still: 6, best: 6, draw: () => import('./rare-sky-tube.js').then((m) => m.tube) },
    // Columns of colored light stand on the snow.
    icelights: { still: 2, best: 3, draw: () => high().then((m) => m.columns) },
};
