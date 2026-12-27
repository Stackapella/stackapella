// The songs whose own place stands on the horizon of their flight (scenery.js), each cut along its skyline from the song's watercolor into web/icons/fly/far/<song>.webp
// by web/tool/fly_far_places.py. Only a place with a skyline that can stand far off is here: no close-up, street, ship or tree, and none is forced (Hillel, 2026-12-25). None
// whose painting asks for a credit either: a saved video shows the horizon, and can't carry one.
//
// `size`, the picture's; `horizon`, where the world's horizon crosses it (of its height, from the top); `at`, the part of its width that stands `az` of the way; `wide` and
// `tall`, as the screen is: `[high, az, high, az]`, far off and then near, `high` how high its top stands over the horizon and `az` how far right of the way, as slopes.
// `of`, what it is; `built`, whether anything's built in it: then its tower or its keep stands off the way, so it's never behind the rings.
export const FAR_PLACES = {
    'abide-with-me': { size: [760, 117], horizon: 0.884, at: 0.5, of: 'a headland with its houses', built: true, wide: [0.077, 0.231, 0.17, 0.42], tall: [0.059, 0.16, 0.13, 0.16] },
    'all-through-the-night': { size: [1000, 121], horizon: 0.861, at: 0.5, of: 'hills at dusk', wide: [0.072, 0.033, 0.16, 0.06], tall: [0.059, 0, 0.13, 0] },
    'amazing-grace': { size: [512, 784], horizon: 0.9, at: 0.63, of: 'a country church', built: true, wide: [0.17, 0.17, 0.4, 0.36], tall: [0.19, 0.135, 0.36, 0.13] },
    'away-in-a-manger': { size: [835, 153], horizon: 0.871, at: 0.6, of: 'an old town on its ridge', built: true, wide: [0.081, 0.231, 0.18, 0.42], tall: [0.063, 0.14, 0.14, 0.14] },
    'balm-in-gilead': { size: [900, 193], horizon: 0.88, at: 0.7, of: 'a wooded hill', wide: [0.099, 0.165, 0.22, 0.3], tall: [0.072, 0.1, 0.16, 0.1] },
    'be-thou-my-vision': { size: [520, 303], horizon: 0.888, at: 0.16, of: "a ruined friary's tower", built: true, wide: [0.144, 0.154, 0.32, 0.28], tall: [0.113, 0.11, 0.25, 0.11] },
    'befiehl-du-deine-wege': { size: [680, 375], horizon: 0.889, at: 0.65, of: "an old city's spire", built: true, wide: [0.144, 0.22, 0.32, 0.4], tall: [0.108, 0.14, 0.24, 0.14] },
    'blow-boys-blow': { size: [560, 218], horizon: 0.888, at: 0.6, of: 'cliffs with a ruin on them', built: true, wide: [0.126, 0.242, 0.28, 0.44], tall: [0.09, 0.15, 0.2, 0.15] },
    'brahms-lullaby': { size: [634, 120], horizon: 0.904, at: 0.33, of: "an old city's towers", built: true, wide: [0.072, 0.143, 0.16, 0.26], tall: [0.054, 0.1, 0.12, 0.1] },
    'bully-in-the-alley': { size: [580, 167], horizon: 0.887, at: 0.4, of: 'a harbor town on its hill', built: true, wide: [0.108, 0.231, 0.24, 0.42], tall: [0.081, 0.15, 0.18, 0.15] },
    'come-ye-thankful-people': { size: [900, 195], horizon: 0.87, at: 0.4, of: 'a long green hill', wide: [0.108, 0.066, 0.24, 0.12], tall: [0.081, 0.03, 0.18, 0.03] },
    'coventry-carol': { size: [680, 258], horizon: 0.885, at: 0.42, of: "an old city's spires", built: true, wide: [0.135, 0.198, 0.3, 0.36], tall: [0.14, 0.13, 0.31, 0.13] },
    'danny-boy': { size: [900, 258], horizon: 0.859, at: 0.42, of: 'a green glen', wide: [0.113, 0.028, 0.25, 0.05], tall: [0.086, 0, 0.19, 0] },
    'deck-the-halls': { size: [1000, 178], horizon: 0.884, at: 0.5, of: 'the hills of Wales', wide: [0.086, 0.055, 0.19, 0.1], tall: [0.068, 0.02, 0.15, 0.02] },
    'ding-dong-merrily-on-high': { size: [700, 282], horizon: 0.892, at: 0.76, of: "an old city's towers", built: true, wide: [0.122, 0.308, 0.27, 0.56], tall: [0.095, 0.16, 0.21, 0.16] },
    'good-king-wenceslas': { size: [460, 452], horizon: 0.889, at: 0.17, of: 'a cathedral', built: true, wide: [0.162, 0.143, 0.36, 0.26], tall: [0.122, 0.1, 0.27, 0.1] },
    'greensleeves': { size: [660, 198], horizon: 0.891, at: 0.5, of: 'a castle over the river', built: true, wide: [0.113, 0.275, 0.25, 0.5], tall: [0.077, 0.16, 0.17, 0.16] },
    'hallelujah-chorus': { size: [560, 301], horizon: 0.892, at: 0.28, of: 'a cathedral', built: true, wide: [0.135, 0.154, 0.3, 0.28], tall: [0.099, 0.1, 0.22, 0.1] },
    'hey-ho-nobody-home': { size: [620, 342], horizon: 0.89, at: 0.74, of: 'an old palace by the river', built: true, wide: [0.153, 0.242, 0.34, 0.44], tall: [0.117, 0.15, 0.26, 0.15] },
    'holy-holy-holy': { size: [470, 350], horizon: 0.892, at: 0.42, of: 'a country church', built: true, wide: [0.135, 0.198, 0.3, 0.36], tall: [0.108, 0.13, 0.24, 0.13] },
    'jerusalem': { size: [800, 432], horizon: 0.887, at: 0.16, of: 'a tower on a green hill', built: true, wide: [0.153, 0.165, 0.34, 0.3], tall: [0.117, 0.11, 0.26, 0.11] },
    'jingle-bells': { size: [820, 606], horizon: 0.88, at: 0.47, of: 'a snowy spire', built: true, wide: [0.162, 0.187, 0.36, 0.34], tall: [0.126, 0.13, 0.28, 0.13] },
    'la-paloma': { size: [760, 239], horizon: 0.889, at: 0.18, of: 'a lighthouse and its castle', built: true, wide: [0.117, 0.165, 0.26, 0.3], tall: [0.09, 0.11, 0.2, 0.11] },
    'loch-lomond': { size: [1024, 308], horizon: 0.64, at: 0.6, of: 'the hills over the loch', wide: [0.15, 0.1, 0.27, 0.1], tall: [0.15, 0, 0.2, 0] },
    'locus-iste': { size: [480, 442], horizon: 0.891, at: 0.77, of: 'a cathedral', built: true, wide: [0.162, 0.275, 0.36, 0.5], tall: [0.122, 0.17, 0.27, 0.17] },
    'los-pollitos-dicen': { size: [900, 191], horizon: 0.888, at: 0.42, of: 'broad hills over a valley', wide: [0.099, 0.066, 0.22, 0.12], tall: [0.074, 0.03, 0.165, 0.03] },
    'michael-row': { size: [1100, 95], horizon: 0.878, at: 0.5, of: 'woods over the water', wide: [0.045, 0.028, 0.1, 0.05], tall: [0.038, 0, 0.085, 0] },
    'now-is-the-month-of-maying': { size: [480, 277], horizon: 0.89, at: 0.49, of: 'a college tower', built: true, wide: [0.153, 0.22, 0.34, 0.4], tall: [0.117, 0.14, 0.26, 0.14] },
    'now-thank-we-all-our-god': { size: [580, 300], horizon: 0.893, at: 0.4, of: 'a castle on its hill', built: true, wide: [0.144, 0.209, 0.32, 0.38], tall: [0.104, 0.13, 0.23, 0.13] },
    'once-in-royal-davids-city': { size: [440, 368], horizon: 0.875, at: 0.9, of: 'a great chapel', built: true, wide: [0.144, 0.275, 0.32, 0.5], tall: [0.113, 0.17, 0.25, 0.17] },
    'riu-riu-chiu': { size: [520, 342], horizon: 0.888, at: 0.67, of: 'a palace and its bell tower', built: true, wide: [0.162, 0.264, 0.36, 0.48], tall: [0.122, 0.16, 0.27, 0.16] },
    'row-row-row': { size: [900, 180], horizon: 0.868, at: 0.55, of: 'hills over a lake', wide: [0.09, 0.066, 0.2, 0.12], tall: [0.068, 0.02, 0.15, 0.02] },
    'silent-night': { size: [1120, 276], horizon: 0.863, at: 0.37, of: 'a village church by the river', built: true, wide: [0.095, 0.176, 0.21, 0.32], tall: [0.072, 0.13, 0.16, 0.13] },
    'skye-boat-song': { size: [520, 263], horizon: 0.889, at: 0.55, of: 'cliffs over the sea', wide: [0.122, 0.231, 0.27, 0.42], tall: [0.09, 0.14, 0.2, 0.14] },
    'the-water-is-wide': { size: [520, 290], horizon: 0.874, at: 0.45, of: 'a hill with a ruined chapel', built: true, wide: [0.126, 0.22, 0.28, 0.4], tall: [0.095, 0.12, 0.21, 0.12] },
    'thine-be-the-glory': { size: [1000, 140], horizon: 0.875, at: 0.48, of: 'mountains over a lake', wide: [0.095, 0.022, 0.21, 0.04], tall: [0.072, 0, 0.16, 0] },
    'tzur-mishelo': { size: [1000, 207], horizon: 0.883, at: 0.55, of: 'a long mountain with snow on it', wide: [0.108, 0.044, 0.24, 0.08], tall: [0.081, 0.02, 0.18, 0.02] },
    'we-gather-together': { size: [520, 290], horizon: 0.888, at: 0.77, of: 'a great old church', built: true, wide: [0.144, 0.253, 0.32, 0.46], tall: [0.108, 0.16, 0.24, 0.16] },
    'wer-hat-dich-so-geschlagen': { size: [1000, 171], horizon: 0.862, at: 0.5, of: 'mountains over a valley', wide: [0.108, 0.033, 0.24, 0.06], tall: [0.081, 0, 0.18, 0] },
    'when-i-survey-the-wondrous-cross': { size: [700, 270], horizon: 0.886, at: 0.42, of: 'a ruined abbey', built: true, wide: [0.117, 0.209, 0.26, 0.38], tall: [0.09, 0.13, 0.2, 0.13] },
    'wie-lieblich-sind-deine-wohnungen': { size: [420, 372], horizon: 0.893, at: 0.88, of: 'a cathedral', built: true, wide: [0.153, 0.242, 0.34, 0.44], tall: [0.113, 0.17, 0.25, 0.17] },
    'will-ye-no-come-back-again': { size: [620, 177], horizon: 0.828, at: 0.4, of: 'wooded hills', wide: [0.099, 0.077, 0.22, 0.14], tall: [0.077, 0.03, 0.17, 0.03] },
};

/** Landscape and light alone, whatever their painting shows (Hillel, 2026-12-25): spirituals and Jewish songs, by the song's own genres. */
const LAND_ALONE = ['spiritual', 'jewish', 'yiddish'];
export const landAlone = (song) => [song?.genre ?? []].flat().some((name) => LAND_ALONE.includes(String(name).trim().toLowerCase()));

/** Whose place it is: a carol's UK version has its song's. */
export const placeOf = (song) => String(song?.id ?? '').replace(/-uk$/, '');

/** Whether it may stand on the horizon of a land with these passes (passes.js). Not with the Red Canyon in it: its rocks come out of the haze over the place, and a church stood inside a tower of rock, or on a bridge's back. */
export const roomFor = (passes) => !passes.some(({ red }) => red);

/** The song's place, or null: none, or something's built in it and this is a song that's flown through land alone. */
export function farPlace(song) {
    const its = Object.hasOwn(FAR_PLACES, placeOf(song)) ? FAR_PLACES[placeOf(song)] : null;
    return its?.built && landAlone(song) ? null : its;
}

const LONGEST = 1500; // ms the opening waits for it: later than that, this flight's without it
const pictures = new Map();
/**
 * Its picture, here before the world is made (wonders/moments.js, `drawingsFor`), so all of it is on the graphics card before the song. Fetched from here and not from scenery.js, which draws it with three.js:
 * a flight's birds and bells are heard where nothing can be drawn, and come through moments.js too.
 */
export async function sceneryFor(song) {
    if (!farPlace(song) || pictures.has(placeOf(song))) return;
    const picture = new Image();
    picture.src = `/icons/fly/far/${placeOf(song)}.webp`;
    const came = picture.decode().then(() => pictures.set(placeOf(song), picture), () => console.info('The painting of the far country did not load: the land is without it'));
    await Promise.race([came, new Promise((resolve) => setTimeout(resolve, LONGEST))]); // a timer for a picture, never audio
}
/** Its picture, or null while it isn't here. */
export const pictureOf = (song) => pictures.get(placeOf(song)) ?? null;
