// Each world's own wonder (docs/fly-worlds-plan.md): the one thing that happens only there, and when. Pure, unit-tested
// (tests/flight-wonders.test.js). A wonder comes in on the song's highest note when that falls in its part of the day, or as a phrase
// begins, so it's the singer who seems to call it. One at a time, beside the way or far ahead, never between the plane and its
// next ring. Respect: nothing built and no crop in the river's or the hills' world, the lights in the snow only with a
// Christmas song (worlds.js gives no other song that world), no faith's symbol, never a person.

/** By world: `[name, the hour]`, the hour as a share of the song: 0.3 the day, 0.62 the sunset, 0.8 the night. */
export const WONDERS = {
    harvest: [['starlings', 0.6]], // ten thousand wings turning over the stubble at sunset
    winter: [['aurora', 0.8]], // the northern lights, and the ice under them
    river: [['fireflies', 0.78]], // the banks light on the beat, and the stars lie down in the water
    hills: [['lupins', 0.34]], // one hill after another turns blue
    sea: [['ship', 0.52], ['glow', 0.8]], // a tall ship drops her sails; by night the sea itself lights
    evening: [['meteors', 0.76]], // the stars fall, under a great low moon
    highlands: [['castle', 0.8]], // the ruin in the loch lights one window at a time (build.js raises it)
    mountains: [['tide', 0.56]], // cloud pours into the valley, and you're over it, the peaks islands in the sunset
    prairie: [['rainbow', 0.2], ['bison', 0.56]], // the rain goes over; then the herd
    spring: [['butterflies', 0.36]], // the flowers get up and fly
    blossom: [['petals', 0.4]], // the wind takes the blossom, all of it, in one long ribbon
    fair: [['balloons', 0.4]], // thirty of them go up together, and at night they glow to the beat
    town: [['fireworks', 0.8]], // over the roofs, on the beat
};

/** When a world's wonders come in this song: `[{ name, beat }]`. */
export function wondersFor(world, course) {
    let before = -Infinity;
    return (WONDERS[world] ?? []).map(([name, hour]) => {
        const near = 0.13 * course.beats;
        const at = hour * course.beats;
        const peak = course.peak?.beat;
        const starts = course.phrases.map(([start]) => start).filter((start) => start > 2);
        const phrase = starts.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a), Infinity);
        let beat = peak !== undefined && Math.abs(peak - at) < near ? peak : Math.abs(phrase - at) < near ? phrase : at;
        beat = Math.max(beat, before + 0.2 * course.beats); // one, and then the other
        before = beat;
        return { name, beat };
    });
}

/** How high the tide of cloud stands in the mountains at `beat`, `k` how far it has come in: under the lowest ground near, so its heads (3 units over it) never reach a ring. */
export const tideLevel = (lay, beat, k) => Math.min(...[-1, 3, 7, 11, 16].map((ahead) => lay.now(beat + ahead).floor)) - 7 + 6.6 * k;
