// The songs whose own place stands on the horizon of their flight (scenery.js), each cut along its skyline from the song's watercolor into web/icons/fly/far/<song>.webp
// by web/tool/fly_far_places.py. Only a place with a skyline that can stand far off is here: no close-up, street, ship or tree, and none is forced (Hillel, 2026-12-25). None
// whose painting asks for a credit either: a saved video shows the horizon, and can't carry one.
//
// `size`, the picture's; `horizon`, where the world's horizon crosses it (of its height, from the top); `at`, the part of its width that stands `az` of the way; `wide` and
// `tall`, as the screen is: `[high, az, high, az]`, far off and then near, `high` how high its top stands over the horizon and `az` how far right of the way, as slopes.
// `of`, what it is; `built`, whether anything's built in it: then its tower or its keep stands off the way, so it's never behind the rings.
export const FAR_PLACES = {
    'all-through-the-night': { size: [1000, 121], horizon: 0.861, at: 0.5, of: 'hills at dusk', wide: [0.072, 0.033, 0.16, 0.06], tall: [0.059, 0, 0.13, 0] },
    'amazing-grace': { size: [512, 784], horizon: 0.9, at: 0.63, of: 'a country church', built: true, wide: [0.17, 0.17, 0.4, 0.36], tall: [0.19, 0.135, 0.36, 0.13] },
    'brahms-lullaby': { size: [634, 120], horizon: 0.904, at: 0.33, of: "an old city's towers", built: true, wide: [0.072, 0.143, 0.16, 0.26], tall: [0.054, 0.1, 0.12, 0.1] },
    'coventry-carol': { size: [680, 258], horizon: 0.885, at: 0.42, of: "an old city's spires", built: true, wide: [0.135, 0.198, 0.3, 0.36], tall: [0.14, 0.13, 0.31, 0.13] },
    'danny-boy': { size: [900, 258], horizon: 0.859, at: 0.42, of: 'a green glen', wide: [0.113, 0.028, 0.25, 0.05], tall: [0.086, 0, 0.19, 0] },
    'deck-the-halls': { size: [1000, 178], horizon: 0.884, at: 0.5, of: 'the hills of Wales', wide: [0.086, 0.055, 0.19, 0.1], tall: [0.068, 0.02, 0.15, 0.02] },
    'ding-dong-merrily-on-high': { size: [700, 282], horizon: 0.892, at: 0.76, of: "an old city's towers", built: true, wide: [0.122, 0.308, 0.27, 0.56], tall: [0.095, 0.16, 0.21, 0.16] },
    'good-king-wenceslas': { size: [460, 452], horizon: 0.889, at: 0.17, of: 'a cathedral', built: true, wide: [0.162, 0.143, 0.36, 0.26], tall: [0.122, 0.1, 0.27, 0.1] },
    'greensleeves': { size: [660, 198], horizon: 0.891, at: 0.5, of: 'a castle over the river', built: true, wide: [0.113, 0.275, 0.25, 0.5], tall: [0.077, 0.16, 0.17, 0.16] },
    'hallelujah-chorus': { size: [560, 301], horizon: 0.892, at: 0.28, of: 'a cathedral', built: true, wide: [0.135, 0.154, 0.3, 0.28], tall: [0.099, 0.1, 0.22, 0.1] },
    'holy-holy-holy': { size: [470, 350], horizon: 0.892, at: 0.42, of: 'a country church', built: true, wide: [0.135, 0.198, 0.3, 0.36], tall: [0.108, 0.13, 0.24, 0.13] },
    'loch-lomond': { size: [1024, 308], horizon: 0.64, at: 0.6, of: 'the hills over the loch', wide: [0.15, 0.1, 0.27, 0.1], tall: [0.15, 0, 0.2, 0] },
    'michael-row': { size: [1100, 95], horizon: 0.878, at: 0.5, of: 'woods over the water', wide: [0.045, 0.028, 0.1, 0.05], tall: [0.038, 0, 0.085, 0] },
    'now-thank-we-all-our-god': { size: [580, 300], horizon: 0.893, at: 0.4, of: 'a castle on its hill', built: true, wide: [0.144, 0.209, 0.32, 0.38], tall: [0.104, 0.13, 0.23, 0.13] },
    'row-row-row': { size: [900, 180], horizon: 0.868, at: 0.55, of: 'hills over a lake', wide: [0.09, 0.066, 0.2, 0.12], tall: [0.068, 0.02, 0.15, 0.02] },
    'silent-night': { size: [1120, 276], horizon: 0.863, at: 0.37, of: 'a village church by the river', built: true, wide: [0.095, 0.176, 0.21, 0.32], tall: [0.072, 0.13, 0.16, 0.13] },
    'skye-boat-song': { size: [520, 263], horizon: 0.889, at: 0.55, of: 'cliffs over the sea', wide: [0.122, 0.231, 0.27, 0.42], tall: [0.09, 0.14, 0.2, 0.14] },
    'the-water-is-wide': { size: [520, 290], horizon: 0.874, at: 0.45, of: 'a hill with a ruined chapel', built: true, wide: [0.126, 0.22, 0.28, 0.4], tall: [0.095, 0.12, 0.21, 0.12] },
    'thine-be-the-glory': { size: [1000, 140], horizon: 0.875, at: 0.48, of: 'mountains over a lake', wide: [0.095, 0.022, 0.21, 0.04], tall: [0.072, 0, 0.16, 0] },
};

/** Landscape and light alone, whatever their painting shows (Hillel, 2026-12-25): spirituals and Jewish songs, by the song's own genres. */
const LAND_ALONE = ['spiritual', 'jewish', 'yiddish'];
export const landAlone = (song) => [song?.genre ?? []].flat().some((name) => LAND_ALONE.includes(String(name).trim().toLowerCase()));

/** Whose place it is: a carol's UK version has its song's. */
export const placeOf = (song) => String(song?.id ?? '').replace(/-uk$/, '');

/** The song's place, or null: none, or something's built in it and this is a song that's flown through land alone. */
export function farPlace(song) {
    const its = Object.hasOwn(FAR_PLACES, placeOf(song)) ? FAR_PLACES[placeOf(song)] : null;
    return its?.built && landAlone(song) ? null : its;
}
