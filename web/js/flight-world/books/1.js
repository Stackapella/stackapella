// The first book of chances: what a flight numbered under 2^32 is chosen from (books.js; docs/fly-worlds-plan.md, "Once flights are shared").
//
// NEVER EDIT THIS FILE. A shared flight is only its number, and this is what the number means: any change here, to a list's order as well, gives people
// another land than the one they shared. A new place, a new moment, other odds: write the next book. tests/flight-books.test.js fails if this one changes.

const WATER = ['lake', 'marsh', 'riverbend', 'bridge'];
const DRY = ['meadow', 'farm', 'orchard', 'woods', 'pines', 'village', 'lavender', 'tulips', 'moor', 'alps', 'grove', 'blossom', 'prairie', 'balloons', 'canyon']; // where there's a bank to run along
const OPEN = ['lake', 'coast', 'islands', 'sails', 'lighthouse']; // wide enough that no bank cuts into what lies on it
const COAST = { peaks: [], ridge: [2.1, 2.7], gap: [[0.05, 0.12], [0.2, 0.36]], fold: [0.3, 0.5], hands: [[0.05, 0.25], [1, 1.2]] }; // land standing off along one side of the sea, and open water on the other

export default {
    /** Songs whose genres can't say where they belong, and why. */
    songs: {
        shenandoah: 'river', // a river song, tagged a shanty
        'shall-we-gather': 'river', // "at the river"
        'lift-every-voice': 'river', // landscape and light alone, as the spirituals
        'skye-boat-song': 'sea', // "over the sea to Skye"
        'the-water-is-wide': 'sea',
        'la-paloma': 'sea', // sung from a ship leaving Havana
        'asleep-in-the-deep': 'sea',
        'with-cat-like-tread': 'sea', // The Pirates of Penzance
        'abide-with-me': 'evening', // "fast falls the eventide"
        'all-through-the-night': 'evening',
        'o-sacred-head-now-wounded': 'evening', // tagged Easter, but sung for the Passion: quiet water, not a spring of butterflies
        'when-i-survey-the-wondrous-cross': 'evening',
        'caro-mio-ben': 'hills', // an Italian love song
        'now-is-the-month-of-maying': 'spring',
        'twinkle-twinkle-little-star': 'starlit',
    },
    /** The first of these that one of the song's genres names decides. Order matters: faith and origin before form. */
    genres: [
        ['hills', ['jewish', 'yiddish']],
        ['winter', ['christmas', 'carol']],
        ['river', ['spiritual', 'blues']],
        ['sea', ['sea shanty']],
        ['evening', ['lullaby']],
        ['highlands', ['scottish', 'irish']],
        ['blossom', ['japanese']],
        ['spring', ['easter']],
        ['harvest', ['thanksgiving']],
        ['fair', ['birthday', 'celebration', 'round', "children's"]],
        ['town', ['barbershop', 'parlor song', 'early popular song']],
        ['mountains', ['classical', 'choral', 'art song', 'comic opera']],
        ['prairie', ['american']],
    ],
    world: 'valley', // any other's

    /** By world (worlds.js says what each field is). */
    worlds: {
        valley: { first: ['meadow'], then: 'farm', places: ['woods', 'farm', 'gorge', 'lavender', 'riverbend'], sunset: ['lake'], night: ['village'], moods: ['gold'] },
        harvest: { first: ['orchard'], then: 'farm', places: ['riverbend', 'farm', 'orchard', 'woods'], sunset: ['lake'], night: ['village'], hours: [[0, 0.24], [0.4, 0.47], [0.64, 0.64], [1, 1]], moods: ['ember', 'gold'] },
        winter: { first: ['meadow'], then: 'pines', places: ['farm', 'gorge', 'pines', 'riverbend'], sunset: ['lake'], night: ['village'], from: 0.2, moods: ['ice'] },
        river: { first: ['riverbend'], places: ['woods', 'marsh', 'gorge', 'meadow', 'riverbend'], sunset: ['lake'], night: ['marsh', 'lake'], wild: true, moods: ['clear', 'ember'] },
        hills: { first: ['grove'], places: ['blossom', 'gorge', 'meadow', 'grove', 'riverbend'], sunset: ['lake', 'grove'], night: ['grove', 'lake'], wild: true, from: 0.1, moods: ['apricot', 'ember'] },
        sea: { first: ['coast'], places: ['islands', 'sails', 'coast', 'islands'], sunset: ['sails'], night: ['lighthouse'], hours: [[0, 0], [0.45, 0.3], [0.64, 0.64], [1, 1]], moods: ['aqua', 'ember'] },
        evening: { first: ['meadow', 'lavender'], places: ['woods', 'riverbend', 'marsh', 'meadow'], sunset: ['lake'], night: ['marsh', 'lake'], from: 0.36, moods: ['lilac', 'rose'] },
        highlands: { first: ['moor'], places: ['gorge', 'pines', 'bridge', 'riverbend', 'moor'], sunset: ['lake'], night: ['lake', 'moor'], hours: [[0, 0.06], [0.4, 0.42], [0.64, 0.63], [1, 0.95]], moods: ['violet'] },
        mountains: { first: ['alps'], places: ['gorge', 'pines', 'bridge', 'riverbend', 'alps'], sunset: ['lake'], night: ['lake', 'pines'], moods: ['alpine', 'rose'] },
        prairie: { first: ['prairie'], places: ['riverbend', 'canyon', 'woods', 'prairie'], sunset: ['prairie', 'canyon'], night: ['prairie'], hours: [[0, 0.04], [0.45, 0.36], [0.64, 0.64], [1, 0.97]], moods: ['storm'] },
        spring: { first: ['blossom'], places: ['meadow', 'riverbend', 'orchard', 'woods', 'gorge'], sunset: ['lake'], night: ['lake', 'meadow'], moods: ['rose', 'candy'] },
        blossom: { first: ['blossom'], places: ['riverbend', 'alps', 'woods', 'blossom'], sunset: ['lake'], night: ['blossom', 'lake'], moods: ['petal'] },
        starlit: { first: ['applebank'], way: [['applebank'], ['millstream'], ['oldbridge', 'meadow'], ['lake'], ['lanterns']], places: ['applebank', 'millstream', 'oldbridge', 'meadow', 'woods', 'riverbend'], sunset: ['lake'], night: ['lanterns'], hours: [[0, 0.2], [0.2, 0.47], [0.4, 0.62], [0.52, 0.71], [0.66, 0.84], [1, 1]], moods: ['lantern'], openings: ['water'] },
        fair: { first: ['balloons'], places: ['farm', 'tulips', 'balloons', 'meadow'], sunset: ['lake'], night: ['village'], moods: ['candy', 'clear'] },
        town: { first: ['riverbend'], places: ['farm', 'orchard', 'balloons', 'meadow'], sunset: ['lake'], night: ['village'], moods: ['ember', 'rose'] },
    },
    /** The places a flight's journey may also visit, and where its sunset and its night may fall. Never anything built or farmed in a `wild` world. */
    farther: {
        valley: { places: ['orchard', 'meadow', 'bridge', 'marsh', 'balloons'], sunset: ['marsh', 'riverbend'], night: ['bridge', 'farm'] },
        harvest: { places: ['meadow', 'bridge', 'lavender'], sunset: ['riverbend', 'farm'], night: ['farm', 'bridge'] },
        winter: { places: ['bridge', 'marsh', 'woods'], sunset: ['riverbend', 'marsh'], night: ['pines', 'bridge'] },
        river: { places: ['blossom', 'lake'], sunset: ['marsh', 'riverbend'], night: ['riverbend'] },
        hills: { places: ['lake', 'canyon'], sunset: ['riverbend'], night: ['riverbend', 'meadow'] },
        sea: { places: ['sails', 'islands'], sunset: ['islands', 'coast'], night: [] },
        evening: { places: ['lavender', 'orchard', 'blossom'], sunset: ['marsh', 'riverbend'], night: ['meadow', 'riverbend'] },
        highlands: { places: ['woods', 'marsh', 'alps'], sunset: ['marsh'], night: ['pines'] },
        mountains: { places: ['woods', 'marsh', 'lake'], sunset: ['marsh', 'riverbend'], night: ['riverbend'] },
        prairie: { places: ['marsh', 'meadow'], sunset: ['marsh', 'riverbend'], night: ['riverbend', 'canyon'] },
        spring: { places: ['blossom', 'marsh', 'farm', 'tulips'], sunset: ['marsh', 'riverbend'], night: ['blossom'] },
        blossom: { places: ['meadow', 'gorge', 'marsh'], sunset: ['riverbend', 'marsh'], night: ['marsh'] },
        starlit: { places: ['orchard', 'riverbend'], sunset: ['riverbend', 'marsh'], night: [] },
        fair: { places: ['orchard', 'riverbend', 'lavender'], sunset: ['riverbend', 'balloons'], night: ['balloons'] },
        town: { places: ['bridge', 'riverbend', 'tulips', 'lavender'], sunset: ['riverbend', 'bridge'], night: ['bridge'] },
    },

    /** What may stand along the sky (wander.js says how it's read), and which of them where; a few twice, for being likelier. */
    skylines: {
        great: { peaks: [[[0.13, 0.2], [9.4, 12], [0.86, 1], [3, 4.2]], [[-0.6, -0.42], [9.5, 12], [0.5, 0.85], [2.6, 3.4]]], ridge: [0.8, 1.1] },
        twins: { peaks: [[[0.07, 0.1], [11, 13], [0.72, 0.86], [2.2, 2.8]], [[0.2, 0.24], [10, 12], [0.9, 1], [2.6, 3.2]]], ridge: [0.6, 0.9] },
        row: { peaks: [[[0.25, 0.29], [8.6, 9.6], [0.85, 0.95], [2.6, 3.2]], [[0.15, 0.17], [11, 12], [0.8, 0.95], [2.3, 2.8]], [[0.07, 0.09], [14, 15], [0.8, 0.95], [2.3, 2.8]], [[-0.02, 0.02], [17, 19], [0.7, 0.85], [2.3, 2.8]]], ridge: [0.4, 0.6] },
        sisters: { peaks: [[[0.02, 0.05], [15, 17], [0.85, 1], [2.4, 3]], [[0.12, 0.15], [14, 16], [0.95, 1], [2.6, 3.2]], [[0.22, 0.26], [15, 17], [0.8, 0.95], [2.4, 3]]], ridge: [0.35, 0.6], gap: [[0.1, 0.2], [0.5, 0.7]] },
        giant: { peaks: [[[0.24, 0.31], [8.8, 9.6], [0.94, 1], [3.6, 4.2]]], ridge: [0.5, 0.8], hands: [[0.5, 0.8], [1, 1]] },
        wall: { peaks: [], ridge: [1.12, 1.36], gap: [[0.05, 0.1], [0.2, 0.3]], fold: [0.26, 0.34], hands: [[0.55, 0.8], [1, 1.1]] },
        teeth: { peaks: [], ridge: [0.92, 1.12], gap: [[0.02, 0.06], [0.24, 0.34]], fold: [0.42, 0.5] },
        far: { peaks: [], ridge: [0.42, 0.6], gap: [[0.02, 0.06], [0.3, 0.5]], fold: [0.3, 0.46] },
        left: { peaks: [[[-0.46, -0.36], [8.4, 9.6], [0.85, 1], [3.4, 4.4]], [[0.2, 0.26], [15, 17], [0.55, 0.7], [2.4, 3]]], ridge: [0.6, 0.85], hands: [[1.1, 1.3], [0.4, 0.7]] },
            coast: COAST,
        lee: { ...COAST, hands: [[0.8, 1], [0.05, 0.25]] },
    },
    sky: {
        valley: ['great', 'twins', 'row', 'sisters', 'giant', 'wall', 'teeth', 'far', 'left'], harvest: ['far', 'great', 'wall', 'sisters', 'teeth', 'left'], winter: ['great', 'twins', 'row', 'sisters', 'giant', 'wall', 'teeth'],
        river: ['far', 'far', 'wall', 'teeth', 'left'], hills: ['far', 'wall', 'teeth', 'left'], sea: ['far', 'coast', 'coast', 'lee', 'wall'], evening: ['far', 'great', 'sisters', 'wall', 'left', 'row'], highlands: ['wall', 'great', 'far', 'left', 'giant'],
        mountains: ['great', 'twins', 'giant', 'row'], prairie: ['great', 'sisters', 'row', 'wall', 'far', 'twins', 'left'], spring: ['great', 'twins', 'row', 'sisters', 'giant', 'far', 'left'], blossom: ['great'], starlit: ['great', 'twins', 'sisters', 'row', 'far', 'left'], fair: ['far', 'wall', 'teeth', 'left', 'great'], town: ['far', 'wall', 'teeth', 'left', 'great'],
    },
    /** What each world may take you through (passes.js), and how likely each is; how often a flight goes down a canyon as well; and how often it has nothing at all. */
    through: {
        valley: { bridge: 3, gorge: 3, arch: 2, avenue: 2, skim: 2 }, harvest: { avenue: 3, bridge: 2, skim: 2 }, winter: { bridge: 3, gorge: 3, avenue: 2, arch: 1 },
        river: { gorge: 3, arch: 2, skim: 2 }, hills: { arch: 2, avenue: 2, gorge: 2, skim: 2 }, sea: { arch: 3, stacks: 3 }, evening: { skim: 3, avenue: 2, bridge: 1 },
        highlands: { gorge: 2, skim: 2, arch: 2, bridge: 2 }, mountains: { gorge: 3, arch: 2, bridge: 2 }, prairie: { gorge: 3, arch: 3, skim: 2 },
        starlit: { skim: 3, avenue: 2 }, // nothing overhead: the sky's the thing
        spring: { avenue: 3, bridge: 2, skim: 2 }, blossom: { avenue: 2, gorge: 2, skim: 2, bridge: 1 }, fair: { bridge: 2, avenue: 3, skim: 2 }, town: { bridge: 3, skim: 2, avenue: 2 },
    },
    canyon: { valley: 0.3, winter: 0.3, river: 0.3, hills: 0.25, sea: 0.3, highlands: 0.35, mountains: 0.4, prairie: 0.5, blossom: 0.2 },
    nothing: 0.1,
    /** The day's weather (wander.js, AIRS), the season, the evening's colors, and which worlds have houses to put in them. */
    weathers: ['clear', 'heaped', 'misty', 'high', 'shower', 'fair'],
    skies: { winter: ['clear', 'fair', 'high', 'misty', 'heaped'], sea: ['clear', 'heaped', 'high', 'fair', 'shower'], prairie: ['clear', 'heaped', 'high', 'fair'], starlit: ['clear', 'heaped', 'high', 'fair', 'misty'] },
    seasons: {
        valley: ['early', 'high', 'late', 'turning'], harvest: ['high', 'turning', 'late'], river: ['early', 'high', 'late'], hills: ['early', 'high', 'late'], sea: ['early', 'high', 'late'], evening: ['early', 'high', 'late', 'turning'],
        highlands: ['early', 'high', 'turning'], mountains: ['early', 'high', 'late', 'turning'], prairie: ['early', 'high', 'late'], spring: ['early', 'high'], blossom: ['early', 'high'], starlit: ['early', 'high', 'late'], fair: ['early', 'high', 'late'], town: ['early', 'high', 'late', 'turning'], winter: ['high'],
    },
    evenings: {
        valley: ['rose', 'ember', 'clear', 'violet'], harvest: ['rose', 'storm'], winter: ['rose', 'violet'], river: ['gold', 'violet'], hills: ['gold', 'rose'], sea: ['gold', 'rose'], evening: ['violet'], highlands: ['rose', 'ember', 'clear'],
        mountains: ['violet', 'gold'], prairie: ['ember', 'gold'], spring: ['gold', 'clear'], blossom: ['rose', 'violet'], starlit: ['clear', 'gold', 'rose'], fair: ['gold', 'rose'], town: ['gold', 'violet'],
    },
    settled: ['valley', 'harvest', 'winter', 'evening', 'mountains', 'spring', 'fair', 'town', 'highlands', 'starlit'],
    /** The first picture (opening.js), where a world has none of its own. */
    openings: ['brook', 'tree', 'flowers', 'water'],

    /** Each world's mornings, the colors each may come up in (mornings.js), and where the sun may come up over a water garden instead, how often. */
    dawns: {
        valley: ['falls', 'winding'], harvest: ['layers'], winter: ['frost'], river: ['water'], hills: ['shoulder'], sea: ['ocean'], evening: ['hush'], highlands: ['loch'],
        mountains: ['summits'], prairie: ['plain'], spring: ['dew'], blossom: ['summit'], fair: ['aloft'], town: ['roofs'], starlit: ['cradle'],
    },
    mornings: {
        falls: ['gold', 'apricot', 'candy'], winding: ['rose', 'gold', 'lilac'], layers: ['honey', 'crimson', 'apricot'], frost: ['pearl', 'ice', 'lilac'], water: ['clear', 'gold', 'rose'], shoulder: ['apricot', 'honey', 'gold'], ocean: ['aqua', 'gold', 'rose'], hush: ['lilac', 'pearl', 'rose'],
        cradle: ['cradle', 'rose', 'gold'], loch: ['heather', 'violet', 'gold'], summits: ['alpine', 'rose', 'gold'], plain: ['crimson', 'honey', 'storm'], summit: ['petal', 'rose', 'pearl'], dew: ['mint', 'gold', 'petal'], roofs: ['ember', 'gold', 'rose'], aloft: ['candy', 'clear', 'rose'],
    },
    gardens: ['valley', 'river', 'hills', 'evening', 'mountains', 'spring', 'blossom', 'starlit', 'fair', 'town'],
    garden: 0.25,

    /** What each place may show (life/cast.js), best first. */
    shows: {
        applebank: ['sheep', 'horses'], millstream: ['heron', 'geese'], oldbridge: ['horses', 'sheep'], lanterns: ['geese', 'heron'],
        riverbend: ['horses', 'deer'], meadow: ['horses', 'sheep', 'deer'], prairie: ['horses', 'deer'], canyon: ['horses'], farm: ['sheep', 'horses'], orchard: ['sheep', 'deer'], tulips: ['sheep', 'horses'], alps: ['sheep', 'deer'], grove: ['deer', 'horses'], blossom: ['deer', 'horses'], balloons: ['horses', 'sheep'],
        woods: ['deer', 'heron'], pines: ['deer', 'horses'], gorge: ['deer'], moor: ['deer', 'horses'], marsh: ['heron', 'geese'], lake: ['geese'], bridge: ['steam'], village: ['steam'], coast: ['whale', 'gulls'], islands: ['whale', 'gulls'], sails: ['gulls', 'whale'], lighthouse: ['gulls'],
    },

    /** Each world's own wonder: `[name, the hour]`, the hour as a share of the song: 0.3 the day, 0.62 the sunset, 0.8 the night. */
    wonders: {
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
        starlit: [['fireflies', 0.68]], // the stars come out, above and in the water; the banks answer them
        fair: [['balloons', 0.4]], // thirty of them go up together, and at night they glow to the beat
        town: [['fireworks', 0.8]], // over the roofs, on the beat
    },
    /** How long each has the stage, in seconds before its note and after; till the end of the song with no second number. `dawn`: it's there at the sunrise too. */
    spans: {
        starlings: [1, 21], aurora: [1], fireflies: [1], lupins: [1, 12], ship: [14, 16, 'dawn'], glow: [1], meteors: [6, 22], castle: [1], tide: [4, 22], rainbow: [12, 13], bison: [6, 16, 'dawn'],
        butterflies: [1, 18], petals: [1, 17], balloons: [3, 24, 'dawn'], fireworks: [1], halo: [9, 17],
    },

    /** The share of flights that have a moment of each kind, and that keep their world's own wonder. */
    odds: { often: 0.72, rare: 1 / 8, legend: 1 / 100 },
    own: 0.78,
    /** The moments: when, where, how long and how likely (wonders/moments.js says what each field is). What each looks like is in wonders/rare-*.js. */
    moments: {
        starlings: { tier: 'rare', stage: 'sky', hours: [0.48, 0.64], calls: ['peak', 'breath'], lead: 0, lasts: 14, worlds: ['valley', 'river', 'hills', 'evening', 'highlands', 'town', 'starlit'] },
        rainbow: { tier: 'rare', stage: 'sky', hours: [0.12, 0.36], calls: ['peak', 'breath'], lead: 4, lasts: 9, worlds: ['valley', 'harvest', 'river', 'sea', 'highlands', 'mountains', 'spring', 'fair'], airs: ['clear', 'fair', 'high', 'heaped'] },
        meteors: { tier: 'rare', stage: 'sky', hours: [0.72, 0.88], calls: ['peak', 'breath'], lead: 1, lasts: 8, worlds: ['valley', 'harvest', 'hills', 'mountains', 'prairie', 'blossom', 'starlit'] },
        butterflies: { tier: 'often', stage: 'land', hours: [0.16, 0.45], calls: ['peak', 'breath'], lead: 0, lasts: 11, worlds: ['valley', 'highlands', 'evening', 'hills', 'blossom', 'fair', 'starlit'], places: ['meadow', 'lavender', 'tulips', 'moor', 'grove', 'blossom', 'orchard', 'applebank', 'millstream'] },
        fireflies: { tier: 'often', weight: 0.35, stage: 'land', hours: [0.7, 0.88], calls: ['breath', 'held'], lead: 0, lasts: Infinity, worlds: ['valley', 'harvest', 'spring', 'blossom', 'evening'] },
        halo: { tier: 'often', stage: 'sky', hours: [0.28, 0.5], calls: ['breath', 'peak'], lead: 5, lasts: 9, worlds: ['winter'], airs: ['clear', 'fair', 'high'] },
        star: { tier: 'often', hours: [0.74, 1], calls: ['peak', 'held', 'breath'], stage: 'sky', lead: 1, lasts: 4, weight: 1.5, beside: ['fireflies'] },
        comet: { tier: 'legend', hours: [0.76, 0.96], calls: ['peak', 'held', 'breath'], stage: 'sky', lead: 3, lasts: Infinity },
        grazer: { tier: 'rare', hours: [0.74, 1], calls: ['peak', 'breath'], stage: 'sky', lead: 3, lasts: 4 },
        milkyway: { tier: 'rare', hours: [0.78, 0.96], calls: ['held', 'peak', 'breath'], not: ['starlit'], stage: 'sky', lead: 3, lasts: Infinity },
        harvestmoon: { tier: 'rare', hours: [0.72, 0.93], calls: ['held', 'breath', 'peak'], not: ['winter', 'starlit'], stage: 'sky', lead: 1.5, lasts: Infinity },
        youngmoon: { tier: 'often', hours: [0.7, 0.86], calls: ['breath', 'held', 'peak'], not: ['starlit'], stage: 'sky', lead: 2.5, lasts: 7 },
        moonring: { tier: 'often', hours: [0.78, 0.98], calls: ['breath', 'held', 'peak'], not: ['starlit'], stage: 'sky', lead: 2, lasts: 6 },
        eclipse: { tier: 'legend', hours: [0.32, 0.57], calls: ['peak', 'held', 'breath'], stage: 'sky', lead: 5, lasts: 7 },
        dawnfire: { tier: 'rare', hours: [0.99, 1], calls: ['dawn'], not: ['winter'], stage: 'sky', lead: 0, lasts: Infinity },
        greenflash: { tier: 'legend', hours: [0.62, 0.76], calls: ['breath', 'held', 'peak'], worlds: ['sea', 'prairie', 'river'], stage: 'sky', lead: 3, lasts: 3.4, weight: 2 },
        doublebow: { tier: 'rare', hours: [0.14, 0.4], calls: ['breath', 'peak', 'held'], not: ['winter', 'prairie'], stage: 'sky', lead: 4, lasts: 8 },
        moonbow: { tier: 'rare', hours: [0.74, 1], calls: ['breath', 'held', 'peak'], not: ['winter', 'prairie', 'starlit'], stage: 'sky', lead: 2, lasts: 6 },
        silk: { tier: 'rare', hours: [0.72, 0.92], calls: ['breath', 'held', 'peak'], not: ['winter', 'starlit'], stage: 'sky', lead: 2, lasts: 7 },
        cloudshape: { tier: 'often', hours: [0.14, 0.48], calls: ['breath', 'held', 'peak'], stage: 'sky', lead: 4, lasts: 6.8 },
        starshower: { tier: 'rare', hours: [0.78, 1], calls: ['held', 'peak', 'breath'], stage: 'sky', lead: 2.5, lasts: 5.6, weight: 1.5, beside: ['fireflies'] },
        starstorm: { tier: 'legend', hours: [0.78, 1], calls: ['held', 'peak', 'breath'], stage: 'sky', lead: 2.5, lasts: 5.6, beside: ['fireflies'] },
        starsnow: { tier: 'legend', hours: [0.8, 1], calls: ['held', 'breath', 'peak'], stage: 'sky', lead: 2, lasts: 7 },
        starwheel: { tier: 'rare', hours: [0.8, 0.97], calls: ['held', 'peak', 'breath'], not: ['starlit'], stage: 'sky', lead: 3, lasts: Infinity },
        starwhale: { tier: 'legend', hours: [0.8, 0.98], calls: ['held', 'breath', 'peak'], stage: 'sky', lead: 3, lasts: 7 },
        ringedworld: { tier: 'legend', hours: [0.74, 0.95], calls: ['held', 'breath', 'peak'], stage: 'sky', lead: 3, lasts: Infinity },
        watermoon: { tier: 'rare', hours: [0.76, 1], calls: ['held', 'breath', 'peak'], not: ['winter', 'starlit', 'valley', 'harvest', 'prairie', 'fair', 'town'], places: OPEN, stage: 'sky', lead: 2, lasts: 6 },
        greatsun: { tier: 'rare', hours: [0.5, 0.68], calls: ['held', 'peak', 'breath'], stage: 'sky', lead: 4, lasts: 8 },
        pearlsky: { tier: 'rare', hours: [0.5, 0.72], calls: ['breath', 'held', 'peak'], stage: 'sky', lead: 4, lasts: 7.6 },
        stormtower: { tier: 'rare', hours: [0.74, 0.98], calls: ['breath', 'held', 'peak'], not: ['winter', 'starlit'], stage: 'sky', lead: 2, lasts: 7 },
        icelights: { tier: 'rare', hours: [0.76, 0.98], calls: ['held', 'breath', 'peak'], worlds: ['winter'], stage: 'sky', lead: 2, lasts: 7, weight: 3 },
        skyful: { tier: 'legend', stage: 'land', hours: [0.26, 0.66], calls: ['peak', 'held', 'breath'], lead: 3, lasts: 9, built: true },
        stag: { tier: 'legend', stage: 'land', hours: [0.6, 0.95], calls: ['held', 'peak', 'breath'], lead: 2, lasts: 7, not: ['sea'], places: DRY },
        paperboats: { tier: 'legend', stage: 'land', hours: [0.72, 0.95], calls: ['breath', 'peak', 'held'], lead: 2, lasts: 7, built: true, not: ['sea', 'winter'], places: ['lake', 'marsh', 'village', 'riverbend'] },
        companion: { tier: 'rare', stage: 'land', hours: [0.08, 0.62], calls: ['breath', 'held'], lead: 2.8, lasts: 9, built: true },
        fox: { tier: 'rare', stage: 'land', hours: [0.1, 0.72], calls: ['breath', 'held'], lead: 2.5, lasts: 8.5, not: ['sea'], places: DRY },
        swans: { tier: 'rare', stage: 'land', hours: [0.12, 0.74], calls: ['peak', 'held', 'breath'], lead: 3, lasts: 7, not: ['sea', 'prairie'], places: WATER },
        owl: { tier: 'rare', stage: 'land', hours: [0.7, 0.96], calls: ['breath', 'held', 'peak'], lead: 2, lasts: 7, not: ['sea'] },
        hummingbird: { tier: 'often', weight: 0.3, stage: 'land', hours: [0.12, 0.64], calls: ['breath', 'held'], lead: 2, lasts: 7, not: ['sea', 'winter'] },
        balloon: { tier: 'rare', stage: 'land', hours: [0.12, 0.7], calls: ['peak', 'held', 'breath'], lead: 3, lasts: 5, built: true, not: ['sea', 'fair', 'winter'] },
        kite: { tier: 'rare', stage: 'land', hours: [0.1, 0.62], calls: ['breath', 'peak'], lead: 3, lasts: 8.5, built: true, not: ['winter'], airs: ['clear', 'fair', 'heaped', 'high'] },
        leap: { tier: 'often', stage: 'land', hours: [0.1, 0.8], calls: ['peak', 'held', 'breath'], lead: 1.2, lasts: 4, not: ['sea', 'winter', 'prairie'], places: WATER },
        dolphins: { tier: 'often', stage: 'land', hours: [0.12, 0.74], calls: ['peak', 'held', 'breath'], lead: 3, lasts: 7, worlds: ['sea'] },
        eagle: { tier: 'often', stage: 'land', hours: [0.12, 0.62], calls: ['breath', 'peak'], lead: 3, lasts: 8, worlds: ['mountains', 'highlands', 'prairie', 'winter'] },
        hare: { tier: 'often', stage: 'land', hours: [0.12, 0.7], calls: ['breath', 'held'], lead: 1.5, lasts: 7.5, worlds: ['winter', 'mountains', 'highlands', 'harvest', 'river'], places: DRY },
        ladybug: { tier: 'often', stage: 'land', hours: [0.5, 1], calls: ['last'], lead: 8, lasts: 2.6, not: ['winter', 'sea', 'prairie'], weight: 0.5 },
        dandelions: { tier: 'often', stage: 'land', hours: [0.12, 0.6], calls: ['breath', 'peak', 'held'], lead: 1.5, lasts: 8, not: ['sea', 'winter', 'harvest'], places: ['meadow', 'farm', 'orchard', 'lavender', 'tulips', 'moor', 'alps', 'grove', 'blossom', 'prairie', 'balloons', 'riverbend'] },
        swanlake: { tier: 'legend', stage: 'land', hours: [0.14, 0.8], calls: ['peak', 'held', 'breath'], lead: 2.5, lasts: 7.5, not: ['sea', 'prairie', 'winter'], places: ['lake', 'marsh'], weight: 2 },
        hillside: { tier: 'legend', stage: 'land', hours: [0.12, 0.74], calls: ['held', 'peak', 'breath'], lead: 2.5, lasts: 7, not: ['sea', 'fair', 'town'], places: DRY },
        mistwhale: { tier: 'legend', stage: 'land', hours: [0.4, 0.96], calls: ['peak', 'held', 'breath'], lead: 4, lasts: 8, not: ['prairie'] },
        dawnballoons: { tier: 'legend', stage: 'sky', calls: ['dawn'], hours: [1, 1.3], lead: 0, lasts: Infinity, built: true, not: ['sea', 'winter'] },
    },
};
