// The lay of the land under a flight (docs/fly-worlds-plan.md): numbers and heights, nothing drawn. The song's journey becomes a way
// through one country, level all through the song and close under its lowest notes, so it's the plane that climbs: each place with its own
// shape, banks as high as the middle notes, a river that falls in the breath between two phrases, a wall the water comes over, and past the
// last note a lake for the sunrise with the great fall at its head. Out at sea it's all water, and islands. No ring ever hangs in the ground (tests/flight-lay.test.js).

import { heightsOf } from '../flight-frame.js';
import { everyNote, inThePicture, pathX, ringBeat } from '../kite-game.js';
import { morningFor } from './mornings.js';
import { floorOf, footOf, LEAN, rimOf } from './canyon.js';
import { beside, closed, corridor, passesFor, raised, sides, within } from './passes.js';
import { PLACES } from './places.js';
import { SAME } from './wander.js';
import { dice } from './worlds.js';

const STEP = 0.5;
const BLEND = 6; // beats a place takes to become the next, either side
const LEVEL = ['wide', 'steep', 'rough', 'river', 'wind', 'fields', 'rows', 'flowers', 'heath', 'sea', 'bend', 'wall', 'spur', 'woods', 'left', 'right', 'under', 'pools'];
export const BEFORE = 14; // beats of land before the first
export const REACH = 640 / 3.5; // and past the last note: as far as the eye goes
const GULF = 1.5; // how far the river goes down in a fall between two phrases
export const AHEAD = 8; // beats: what you look at lies ahead of you, so a phrase's place does too
const RISE = 11; // seconds the land takes to be at its own level again, too slowly to be seen
const STEEP = 4.5; // how high a wall in mid-journey stands, that you fly over with its water

const smooth = (x) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
};

/** Soft bumps, -1 to 1, the same for the same place. */
function rolling(seed) {
    const cell = (x, y) => {
        const s = Math.sin(x * 127.1 + y * 311.7 + seed * 0.001) * 43758.5453;
        return s - Math.floor(s);
    };
    const at = (x, y) => {
        const i = Math.floor(x);
        const j = Math.floor(y);
        const f = x - i;
        const g = y - j;
        const a = f * f * (3 - 2 * f);
        const b = g * g * (3 - 2 * g);
        return (cell(i, j) * (1 - a) + cell(i + 1, j) * a) * (1 - b) + (cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a) * b;
    };
    return (x, y) => (at(x, y) * 0.65 + at(x * 2.3 + 9, y * 2.3) * 0.35) * 2 - 1;
}

/**
 * `now(beat)` the place's numbers there (one object, rewritten each call), `height(x, beat)`, `shore(x, beat)` (under 0 is water),
 * `water(beat)` its level, `wood(x, beat)` how wooded, `lips` the brinks and walls (`{ beat, up, x, low, high }`), `legs` the
 * journey's places (each with its `phrase`) and `all` with the land past them, `knoll` to raise an island. `nature` (places.js) bends it to a world's own shape,
 * and `morning` (mornings.js) the land the sun comes up on; `today` (wander.js) is this flight's own. `opening` (opening.js) lays out the first picture: its stream, and the ground the plane rests on.
 */
export function layOfTheLand({ course, journey, seed, nature, morning = morningFor('valley', seed), opening = null, today = SAME, avoid = [], herds = [], BEAT, UNIT }) {
    const { woods = 1, wall = 19, spur = 17, broad = 1, river = 0, built = true, falls: falling = true } = nature;
    const noise = rolling(seed % 100000);
    const roll = dice(seed ^ 0x6a4d);
    const yOf = heightsOf(course);
    const lowestIn = (a, b) => yOf(Math.min(course.high, ...inThePicture(course).filter((note) => note.beat + note.length > a && note.beat < b).map((note) => note.midi)));
    const highestIn = (a, b) => yOf(Math.max(course.low, ...inThePicture(course).filter((note) => note.beat + note.length > a && note.beat < b).map((note) => note.midi)));
    const sea = PLACES[journey[0].place].sea > 0.5;
    const dress = (place, over = {}) => ({ ...Object.fromEntries(LEVEL.map((name) => [name, place[name] ?? 0])), wide: place.wide * broad, river: place.sea ? 400 : Math.max(place.river, Math.min(river, place.river + river * 0.6)), wall: wall * (place.wall ?? 1), spur, woods: (place.woods ?? 0.5) * woods, ...over });
    const buildOf = (place) => (!place.build || (!built && !['boats', 'falls'].includes(place.build)) ? null : place.build);
    /** A place's numbers as this flight finds them: wider or narrower, one side higher, its water broader or straying further, but never past the valley's own floor. */
    const ours = (numbers, i, stop) => {
        if (!today.valley) return numbers;
        const t = today.valley.legOf(i, stop > course.beats * 0.52);
        const [sunward, other] = t.hands;
        const wide = Math.max(17, numbers.wide * t.wide);
        return {
            ...numbers, wide, spur: numbers.spur * t.spur, woods: numbers.woods * today.woods,
            river: numbers.sea > 0.5 ? 400 : Math.min(numbers.river * t.river, wide * 0.95), wind: Math.min(numbers.wind * t.wind, wide * 0.72),
            left: morning.flip ? other : sunward, right: morning.flip ? sunward : other,
        };
    };
    const rise = RISE / course.secondsPerBeat;
    const over = () => 0.7;
    // How high you feel is how high you sing, and it's the plane that climbs: the floor lies level all through the song, just under all that goes by on its
    // lowest notes (passes.js, `corridor`), a wing's width or two under you there, and never answers the tune.
    const needed = corridor(course, UNIT, BEAT);
    const end = course.beats;
    const sung = everyNote(course.notes);
    let deepest = Infinity;
    for (let b = 0; b <= course.beats; b += 0.5) deepest = Math.min(deepest, needed.low(b));
    const tune = () => deepest;
    const sungAt = (beat) => (lowestIn(beat - 0.75, beat + 0.75) + highestIn(beat - 0.75, beat + 0.75)) / 2;
    const usual = Array.from({ length: Math.ceil(course.beats) }, (_, b) => sungAt(b)).sort((a, b) => a - b)[Math.floor(course.beats * 0.5)];
    const legs = journey.map((leg, i) => {
        const place = PLACES[leg.place];
        const [start, stop] = [i ? leg.start + AHEAD : leg.start, leg.stop + AHEAD];
        return { ...leg, start, stop, phrase: [leg.start, leg.stop], trees: place.trees, isles: place.isles, build: buildOf(place), numbers: ours(dress(place, { bend: leg.side, under: over(place), left: 1, right: 1 }), i, stop) };
    });

    // The brinks: early in the first phrase, and in a long song again each time the journey has climbed back to open meadow.
    const lips = [];
    const brink = (beat) => lips.push({ beat, up: false, seed: roll() * 50 });
    if (!sea) {
        if (legs.length > 1) {
            legs[0].high = true;
            brink(Math.min(5.5, (legs[0].stop - legs[0].start) * 0.45));
        }
        for (let i = 5; i < legs.length - 2; i += 5) {
            legs[i].high = true;
            brink(legs[i].start + Math.min(7, (legs[i].stop - legs[i].start) * 0.5));
        }
        // A wall across the way, its water falling toward you as you come, and then under you.
        if (falling) legs.forEach((leg) => {
            if (leg.build === 'falls' && !leg.high && !lips.some((lip) => Math.abs(lip.beat - leg.start - 6) < 26)) lips.push({ beat: leg.start + Math.min(6, (leg.stop - leg.start) * 0.5), up: true, seed: roll() * 50 });
        });
        lips.sort((a, b) => a.beat - b.beat);
    }

    // Where the land comes round the way (passes.js).
    const passes = passesFor({ course, through: today.through, canyon: today.canyon, red: today.red, seed, lips, climb: 15 * today.rise, avoid, herds, BEAT, UNIT, lowest: lowestIn });
    if (!sea) {
        // A river falls between two phrases, in the breath, where the plane flies level: never as it climbs.
        const own = dice(seed ^ 0x6c1f);
        const down = [];
        const clear = (beat) => beat > 7 && beat < end - 9 && passes.every((pass) => beat < pass.from - 1.8 || beat > pass.to + 2.5) && lips.every((lip) => !lip.up || Math.abs(lip.beat - beat) > 14) && down.every((lip) => Math.abs(lip.beat - beat) > rise + 16);
        for (const [start] of course.phrases) {
            const [last, first] = [sung.findLast((note) => note.beat < start - 0.01), sung.find((note) => note.beat >= start - 0.01)];
            if (!last || !first) continue;
            const beat = (ringBeat(last) + ringBeat(first)) / 2 + 0.4;
            if (clear(beat)) down.push({ beat, up: false, gulf: GULF * (0.85 + 0.3 * own()), seed: own() * 50 });
        }
        lips.splice(0, lips.length, ...[...lips.filter((lip) => lip.up), ...down].sort((a, b) => a.beat - b.beat));
    }
    const bridges = passes.filter((pass) => pass.kind === 'bridge');
    const gorges = passes.filter((pass) => pass.kind === 'gorge');
    const skims = passes.filter((pass) => pass.level !== undefined);
    const narrows = passes.filter((pass) => pass.kind === 'gorge' || pass.kind === 'avenue');
    const gorgeAt = (beat) => gorges.find((pass) => beat > pass.from && beat < pass.to + 2.2);
    const canyons = passes.filter((pass) => pass.kind === 'canyon');
    const canyonAt = (beat) => canyons.find((pass) => beat > pass.from && beat < pass.to + 2.2);

    // After the last note: a lake the sun rises over, and at its head, far off, the great wall and its fall.
    const last = legs.at(-1);
    last.stop = end + 9;
    // The last picture is composed on its own: its lake lies well down, whatever height the tune ends on.
    const lake = tune(end) - (Math.min(lowestIn(last.start - 6, last.stop) - Math.max(6, PLACES[last.place].drop - 1), -3.6) - (sea ? 0 : 2.5));
    const dawn = { ...last, place: 'dawn', start: last.stop, stop: end + 62, build: 'dawn', high: false, numbers: { ...last.numbers, under: lake, river: sea ? 400 : morning.river ?? 14, wind: 5, wide: sea ? last.numbers.wide : (morning.wide ?? 48) * broad, fields: 0, rows: 0, flowers: sea ? 0 : morning.flowers ?? 0.8, rough: 1.6, woods: 0.6 * woods, heath: last.numbers.heath * 0.6 } };
    const beyond = { ...dawn, place: 'beyond', start: dawn.stop, stop: end + REACH + 60, build: null, trees: [], numbers: { ...dawn.numbers, river: sea ? 400 : Math.min(9, dawn.numbers.river), woods: 0.85 * woods, flowers: 0.2, spur: spur * 1.4 } };
    const all = [...legs, dawn, beyond];
    const HEAD = 27;
    if (!sea && morning.head) lips.push({ beat: end + 74, up: true, head: true, seed: roll() * 50 });

    const rows = Math.ceil((end + REACH + BEFORE + 60) / STEP) + 1;
    const table = LEVEL.map(() => new Float32Array(rows));
    let at = 0;
    for (let r = 0; r < rows; r++) {
        const beat = -BEFORE - 4 + r * STEP;
        while (at < all.length - 1 && beat > all[at].stop) at++;
        const leg = all[at];
        const reach = Math.min(BLEND, (leg.stop - leg.start) / 2.2);
        const next = all[at + 1];
        const before = all[at - 1];
        let other = leg;
        let k = 0;
        if (next && beat > leg.stop - reach) [other, k] = [next, (beat - (leg.stop - reach)) / (2 * reach)];
        else if (before && beat < leg.start + reach) [other, k] = [before, (leg.start + reach - beat) / (2 * reach)];
        k = smooth(Math.min(0.5, Math.max(0, k)));
        LEVEL.forEach((name, i) => {
            let a = leg.numbers[name];
            let b = other.numbers[name];
            if (name === 'river') [a, b] = [Math.min(a, 150), Math.min(b, 150)]; // a river opens into the sea over its last stretch
            table[i][r] = a + (b - a) * k;
        });
    }
    const made = Object.fromEntries([...LEVEL, 'floor'].map((name) => [name, 0]));
    const UNDER = LEVEL.indexOf('under');
    const groundAt = (beat) => {
        const f = Math.min(rows - 1.001, Math.max(0, (beat + BEFORE + 4) / STEP));
        const i = Math.floor(f);
        const y = tune(beat) - table[UNDER][i] * (1 - f + i) - table[UNDER][i + 1] * (f - i);
        return y + (tune(end) - lake - y) * smooth((beat - end + 2.6) / 5.6); // and as the last note is held it opens for good
    };

    const tail = pathX(end);
    // Past the last note the way bends toward the sunrise, so its light runs down the water.
    const wayAt = (beat) => {
        const k = smooth((beat - end) / 26);
        return pathX(beat) * (1 - k) + k * (tail + morning.az * 0.8 * (beat - end) * BEAT);
    };
    for (const lip of lips) {
        lip.x = wayAt(lip.beat) + (lip.head ? 15 : 0);
        const level = groundAt(lip.beat);
        [lip.low, lip.high] = lip.head ? [level, level + HEAD] : lip.up ? [level - STEEP, level] : [level - lip.gulf, level];
    }
    /** How far through a brink a place is, 0 to 1. Its line is ragged; a wall at the valley's head curves round toward you. */
    const through = (lip, x, beat) => {
        const dx = x - lip.x;
        const ragged = noise(x * 0.055 + lip.seed, 3.3) * 1.5 + noise(x * 0.018, lip.seed) * (lip.up ? 2.4 : 3.2);
        const curve = lip.up ? Math.min(lip.head ? 26 : 12, (Math.max(0, Math.abs(dx) - 9) / 52) ** 1.6 * 7) : -Math.min(6, (dx / 60) ** 2 * 1.6);
        const wide = lip.up ? 1.7 + Math.min(9, Math.abs(dx) * 0.035) : 1.5 + Math.min(5, Math.abs(dx) * 0.03);
        const t = (beat - lip.beat + ragged * Math.min(1, Math.abs(dx) / 14) + (lip.up ? 0 : 0.35 * noise(x * 0.17, lip.seed) + 0.75 * Math.cos(Math.min(3.14, Math.abs(dx + 3 * noise(lip.seed, 1)) / 4))) + curve) / wide + 0.5;
        if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
        const s = smooth(t); // ledges in the rock
        return Math.min(1, Math.max(0, s + 0.05 * Math.sin(s * 15 + noise(x * 0.04, lip.seed) * 7) * Math.sin(s * Math.PI)));
    };
    const afloat = []; // what floats about the last drop (`drawn`)
    const dropping = (beat) => beat > end - 6 && beat < end + 12;
    // The edge of the last drop is ragged. (Added up in this order: a shared flight's land is the same to the last bit.)
    const torn = (x, beat) => beat + 1.1 * noise(x * 0.12, 8.3) + 0.5 * noise(x * 0.33, 2.7);
    function floorAt(x, beat, at = dropping(beat) ? torn(x, beat) : beat) {
        let y = groundAt(at);
        for (const lip of lips) {
            if (beat < lip.beat - 40) break;
            if (lip.head) y += HEAD * through(lip, x, beat);
            else if (lip.up) {
                // The land sinks toward the wall's foot, and stands at its own height again from its top.
                if (beat < lip.beat + 14) y -= STEEP * smooth((beat - lip.beat + 24) / 13) * (1 - through(lip, x, beat));
            } else if (beat < lip.beat + 3 + rise) y -= lip.gulf * through(lip, x, beat) * (1 - smooth((beat - lip.beat - 3) / rise));
        }
        return y;
    }
    function now(beat) {
        const f = Math.min(rows - 1.001, Math.max(0, (beat + BEFORE + 4) / STEP));
        const i = Math.floor(f);
        const t = f - i;
        for (let c = 0; c < LEVEL.length; c++) made[LEVEL[c]] = table[c][i] * (1 - t) + table[c][i + 1] * t;
        if (made.sea < 0.5) {
            // Water to fly low over; and through a gorge it runs straight and narrow.
            for (const pass of skims) if (pass.kind === 'skim' && made.fields < 0.5) made.river = Math.max(made.river, 15 * raised(pass, beat));
            for (const pass of narrows) {
                if (beat < pass.from - 8 || beat > pass.to + 11) continue;
                const k = smooth((beat - pass.from + 8) / 9) * (1 - smooth((beat - pass.to - 1) / 10)); // slowly, or the river would kink
                made.river += (Math.min(made.river, 4.2) - made.river) * k;
                made.wind *= 1 - 0.92 * k;
            }
        }
        made.floor = floorAt(wayAt(beat), beat); // the land's own level, by the way itself
        return made;
    }
    const phase = roll() * 6;
    const sunward = sea ? 0 : morning.dusk < 0 ? -1 : 1; // a lake lies out toward the evening sun, and its other bank goes by close to you
    const { slow = 1, turn: turning = 1 } = today.valley ?? {};
    const calm = (beat) => 1 - smooth((beat - end - 2) / 12) * 0.6;
    const riverAt = (beat, m) => wayAt(beat) + m.wind * calm(beat) * (Math.sin(beat * 0.15 * slow + phase) * 0.72 + Math.sin(beat * 0.066 * slow + phase * 2) * 0.55) + (m.river < 12 ? m.bend * 2 : 0) + sunward * Math.min(150, Math.max(0, m.river * 0.72 - 6)) * (1 - smooth((beat - end + 1) / 8));
    const knolls = [...(opening?.knolls ?? [])];
    const cuts = []; // where a railway runs, how high the land may be by it: never over its rails (rails.js)
    const room = {};
    /** How far up a gorge's wall a place is: 0 on its floor, 1 at its rim and past it. */
    const walled = (pass, x, beat) => {
        sides(pass, beat, room);
        const ragged = 1.1 * (1 + noise(beat * 0.9, x > wayAt(beat) ? 5 : 45)); // ribs, that only ever stand back
        const past = Math.max(x - room.right, room.left - x) - 0.2 - ragged - 11 * (1 - closed(pass, beat));
        return smooth(past / 5);
    };
    /** How far past a canyon wall's foot a place is; under 0 on its floor. */
    const behind = (pass, x, beat) => { const hand = x > wayAt(beat) ? 1 : -1; return hand * (x - footOf(pass, beat, hand)); };
    const face = (x, beat) => {
        const pass = gorgeAt(beat);
        let k = 0;
        const canyon = canyonAt(beat);
        if (canyon) { const past = behind(canyon, x, beat); if (past > 0 && past < LEAN + 3) k = closed(canyon, beat); }
        if (pass) {
            const t = walled(pass, x, beat);
            k = closed(pass, beat) * Math.min(1, 6 * t * (1 - t));
        }
        for (const lip of lips) {
            if (!lip.up || Math.abs(beat - lip.beat) > 40) continue; // a river goes over its own fall
            const t = through(lip, x, beat);
            k = Math.max(k, Math.min(1, 6 * t * (1 - t)));
        }
        return k;
    };

    function waterline(x, beat, m = now(beat)) {
        let width = m.river * (0.86 + 0.26 * Math.sin(beat * 0.21 + phase) + 0.22 * noise(beat * 0.2, 7) + (m.river > 16 && m.river < 100 ? 0.24 * noise(beat * 0.08, x > riverAt(beat, m) ? 17 : 27) : 0));
        let mid = riverAt(beat, m);
        const own = opening && !sea && beat < opening.until ? opening.brook(beat, mid, width) : null;
        if (own) [mid, width] = own;
        const canyon = canyonAt(beat);
        if (canyon) {
            // The river has the canyon's floor, and leaves a beach in each bend.
            const k = smooth((beat - canyon.from) / 3) * (1 - smooth((beat - canyon.to + 1) / 3.2));
            const { middle, half } = floorOf(canyon, beat);
            mid += (middle - mid) * k;
            width += (half * (sea ? 1.3 : 0.5 + 0.14 * noise(beat * 0.5, 61)) - width) * k;
        }
        // By a wall the river comes to the fall's own foot, and leaves from its head.
        for (const lip of lips) if (lip.up) mid += (lip.x - mid) * smooth(1.6 - Math.abs(beat - lip.beat) / 9);
        let d = m.river < 0.3 ? 40 : Math.abs(x - mid) - width;
        if (m.pools > 0.01 && !gorgeAt(beat) && !canyon) {
            // A water meadow: sheets of water lie about in its grass, longer than they're wide, as far off as the ground's own sheet is fine enough to draw them.
            const side = Math.abs(x - wayAt(beat));
            d = Math.min(d, (0.12 + 1.6 * (1 - m.pools * shoulders(beat)) - noise(x * 0.085, beat * 0.17 + 21) - 0.25 * noise(x * 0.3, beat * 0.7)) * 9 + 14 * smooth((side - 24) / 12));
        }
        if (gorgeAt(beat) && face(x, beat) > 0.02) d = Math.max(d, 4);
        if (canyon) { const k = closed(canyon, beat); d += Math.max(0, 2.2 * (behind(canyon, x, beat) - 12 * (1 - k)) - d) * smooth(k * 3); }
        for (const k of knolls) {
            const away = Math.hypot(x - k.x, (beat - k.beat) * BEAT * (k.long ?? 1));
            if (away > k.r * 1.6) continue;
            d = Math.max(d, (k.r * (1 + 0.28 * noise(x * 0.09 + k.x, beat * 0.4)) - away) * 0.9);
        }
        for (const lip of lips) {
            // The pool under the fall; and no water lies on a face.
            if (lip.up) d = Math.min(d, Math.hypot((x - lip.x) / 1.5, (beat - lip.beat + 5.2) * BEAT) - 11);
            if (Math.abs(beat - lip.beat) < 40 && face(x, beat) > 0.02) d = Math.max(d, 4);
        }
        return d;
    }
    const shoulders = (beat) => smooth((beat - 7) / 5) * (1 - smooth((beat - end + 5) / 7));
    const ridged = (x, y) => 1 - Math.abs(noise(x, y)) * 1.7;
    let laid = null;
    let leveled = true;
    /** Where the great piers stand, and an arch's two legs, and how high the ground is made there: near the low side of the bank. */
    const pads = () => {
        if (laid) return laid;
        leveled = false;
        laid = passes.filter((pass) => pass.kind === 'bridge' || (pass.kind === 'arch' && !sea)).flatMap((pass) => [-1, 1].map((hand) => {
            const legs = pass.kind === 'arch';
            const [wide, long] = legs ? [4.6, 6] : [2.2, 3.2];
            const x = pass.x + hand * (pass.half + (legs ? 8 : 1.2));
            const heights = [-1, 1].flatMap((dx) => [-1, 0, 1].map((o) => height(x + dx * wide * 0.55, pass.beat + (o * long * 0.75) / BEAT)));
            const [low, high] = [Math.min(...heights), Math.max(...heights)];
            const level = Math.max(now(pass.beat).floor - 0.1, low + (high - low) * 0.3);
            return { x, beat: pass.beat, wide, long, before: legs ? 17 : long, soft: legs ? 5 : 3, level: legs ? Math.min(level, now(pass.beat).floor + 0.9) : level }; // an arch's by the water that cut it
        }));
        leveled = true;
        return laid;
    };
    function height(x, beat, bare = false) {
        const m = now(beat);
        const s = beat * BEAT;
        const bottom = floorAt(x, beat);
        const d = waterline(x, beat, m);
        const level = bottom - 0.6;
        if (d <= 0) return level;
        const dx = x - wayAt(beat);
        const side = Math.abs(dx);
        const hand = dx > 0 ? 31 : 57;
        let y = level + 0.6;
        if (m.sea < 0.5) {
            // Spurs come down into the valley, first from one side and then the other, so it opens as you go.
            const turn = Math.sin(s * 0.023 * turning + phase + (dx > 0 ? 0 : 2.9)) * 0.6 + noise(s * 0.02, hand) * 0.7;
            const inner = Math.max(m.wide * 0.86, 21, m.wide - turn * m.spur);
            const past = Math.max(0, side - inner);
            const crest = m.wall * (dx > 0 ? m.right : m.left) * (0.86 + 0.42 * noise(s * 0.011, hand + 5) + 0.2 * Math.max(0, turn));
            y = bottom + crest * (1 - Math.exp((-(past ** 1.22) * m.steep) / Math.max(8, crest)));
            // The land beside the way comes up to the tune's own middle: on low notes you're down between banks and shoulders of meadow, on middle ones among
            // their tops, and on high ones out over them.
            const k = shoulders(beat) * (1 - 0.8 * m.pools) * (canyonAt(beat) ? 1 - closed(canyonAt(beat), beat) : 1);
            if (k > 0) {
                const { left, right } = needed.sides(beat);
                const reach = dx > 0 ? x - right : left - x;
                const rolls = noise(s * 0.026, hand + 3);
                const stand = Math.max(0, usual + 0.4 + 2.4 * rolls - bottom);
                y += k * stand * (0.86 + 0.34 * noise(s * 0.13 + hand, x * 0.13)) * smooth((d - 2) / 11) * smooth((reach - 0.3 - 2.2 * (1 + noise(s * 0.08, hand + 13)) - 1.7 * (1 + noise(s * 0.17, hand + 41)) - 0.45 * (1 + noise(s * 0.47, x * 0.2 + hand))) / (6.8 + 2.2 * rolls)); // its foot wanders in and out: a bank, never a ramp
            }
            const up = smooth(past / 46);
            y += (ridged(s * 0.03 + x * 0.008, x * 0.012 + hand) - 0.5) * crest * 0.46 * up;
            y += (ridged(s * 0.075 + x * 0.02, x * 0.03 + hand) - 0.5) * crest * 0.1 * up;
            const pass = bare ? null : gorgeAt(beat);
            if (pass) {
                // A gorge: its walls stand over the way, and lie back into the hills behind them.
                const tall = Math.max(8, pass.top - bottom + 5) * (0.92 + 0.3 * noise(s * 0.05, hand + 9)) * closed(pass, beat);
                const back = 1 - 0.75 * smooth((side - 16) / 44);
                y = Math.max(y, bottom + tall * back * (0.94 * walled(pass, x, beat) + 0.06 * Math.sin(walled(pass, x, beat) * 9)));
            }
            for (const pass of bridges) {
                // The hills a bridge runs into: a shoulder of land either side, as high as its road.
                const along = Math.abs(beat - pass.beat) * BEAT;
                const out = Math.abs(x - pass.x);
                if (along > 46 || out < pass.bank - 9) continue;
                const ragged = 5 * noise(x * 0.03, s * 0.04 + hand);
                const k = smooth((out - pass.bank + 9 - Math.max(0, along - 4) * 0.35) / 15) * smooth((46 - along + ragged) / 30);
                y = Math.max(y, bottom + (pass.deck + 0.5 - bottom + 0.05 * (out - pass.bank)) * k);
            }
            y += noise(x * 0.045, s * 0.045) * m.rough * smooth((side - 3) / 16) * (1 + Math.min(1.4, past / 40)) * (0.35 + 0.65 * smooth((d - 2) / 14));
        }
        const canyon = bare ? null : canyonAt(beat);
        if (canyon) {
            // Behind the wall that's built there (passages.js), the land as high as its rim, and lying back from it.
            const past = behind(canyon, x, beat);
            const rim = rimOf(course, noise, canyon, beat, x > wayAt(beat) ? 1 : -1) - 0.7;
            const lie = 1 - 0.55 * smooth((past - 16) / 40) + 0.12 * noise(x * 0.05, s * 0.04);
            y = Math.max(y, bottom + (rim - bottom) * smooth(closed(canyon, beat) * 1.15) * Math.min(1, lie) * smooth((past - LEAN - 2.2) / 4)); // well back of it, so the land's own coarse sheet never cuts through the rock
        }
        for (const k of knolls) {
            const away = Math.hypot(x - k.x, (beat - k.beat) * BEAT * (k.long ?? 1)) / k.r;
            if (away >= 1.5) continue;
            const t = Math.max(0, 1 - away);
            if (k.level) { // a headland, level on top: somewhere to stand
                y = Math.max(y, level + 0.6 + k.h * smooth(t * 2.6));
                continue;
            }
            y = Math.max(y, level + k.h * (k.cliff ? Math.min(1, t * 3.4) * (0.82 + 0.18 * t) : t * t * (3 - 2 * t)) * (1 + (k.whole ? 0.12 : 0.3) * noise(x * 0.12, s * 0.12))); // `whole`: there's a tunnel in it (rails.js)
        }
        if (beat > 2 && beat < end) {
            // Whatever it is, an island or a rise, it lies down where something is to go by.
            const { left, right } = needed.sides(beat);
            const cap = needed.low(beat) - 0.6;
            // Its side is a bank, not a ditch's: it wanders, and only ever further off.
            if (y > cap) y = cap + (y - cap) * smooth((Math.max(x - right, left - x) - 0.7 * (1 + noise(s * 0.085, hand + 23)) - 0.25 * (1 + noise(s * 0.31, hand + 29))) / (3.4 + 1.4 * noise(s * 0.05, hand + 37)));
        }
        for (const cap of cuts) y = Math.min(y, cap(x, -s));
        // What stands over the way stands on level ground, not in the slope of a bank; before an arch's legs it runs on toward you, so you see them to their feet.
        if (leveled) for (const { x: px, beat: at, wide, long, before, soft, level: flat } of pads()) {
            const k = 1 - smooth(Math.max(Math.abs(x - px) - wide, (beat - at) * BEAT - long, (at - beat) * BEAT - before) / soft);
            if (k > 0) y += (flat - y) * k;
        }
        const over = Math.max(0, side - 330) / 90; // down at the sheet's edges, behind its own hills
        y -= over * over * 40;
        const bank = Math.min(1, d / 7);
        return level + (Math.max(y, level + 0.25) - level) * bank * bank * (3 - 2 * bank) + 0.02;
    }
    /**
     * The ground as it's drawn (land.js), `{ y, bank }`: `height`, but the river lies level to the lip of its last drop, at the way's own `water`, where the ragged edge had it
     * lean over to one side. Only how it looks: whatever stands, floats or lands asks the others, so no shared flight's land has changed; and round what
     * asked for the water's level at its own place (`waterAt`: a boat, a rock, a lily pad) the water stays where it was, under it.
     */
    function drawn(x, beat) {
        const at = { y: height(x, beat), bank: 0 };
        if (!dropping(beat)) return at;
        const m = now(beat);
        const d = waterline(x, beat, m);
        if (d >= 0) return at; // the banks are as they were, and come down to the water where it lies lower now
        let floats = 1;
        for (const [ax, near] of afloat) floats = Math.min(floats, smooth((Math.hypot(x - ax, (beat - near) * BEAT) - 2) / 5));
        const way = wayAt(beat);
        const little = (x0) => 0.2 * noise(x0 * 0.12, 8.3) + 0.3 * noise(x0 * 0.33, 2.7);
        const higher = (at.y - floorAt(x, beat, torn(way, beat) + little(x) - little(way)) + 0.6) * floats;
        at.y -= higher * smooth(-d / Math.min(1.2, 0.35 * m.river));
        if (higher > 0.3 && d > -1.2) at.bank = 0.5 * (1 + d / 1.2); // what still stands over the river there is no water now
        return at;
    }
    /** How wooded a place is, 0 to 1: forests in masses, with glades and meadows left open, and the way itself always clear. */
    function wood(x, beat, m = now(beat)) {
        const s = beat * BEAT;
        const side = Math.abs(x - wayAt(beat));
        const v = noise(x * 0.017 + 40, s * 0.017) * 0.6 + noise(x * 0.05, s * 0.05 + 70) * 0.25 + Math.min(0.5, side / 160);
        return smooth((v + m.woods * 0.72 - 0.42) / 0.22) * Math.min(1, m.woods * 2.2) * smooth((side - 15) / 12) * (1 - face(x, beat)) * (m.sea > 0.5 ? 0 : 1);
    }
    // Islands in the river, long and low, that part it.
    if (today.eyots && !sea) {
        const own = dice(seed ^ 0x2e7b);
        for (let beat = 18 + own() * 12; beat < end - 6; beat += 7 + own() * 16) {
            const m = now(beat);
            const r = Math.min(9, m.river * (0.5 + own() * 0.4));
            const [on, aside] = [own() < today.eyots, own() - 0.5];
            if (!on || r < 3 || lips.some((lip) => Math.abs(lip.beat - beat) < 14) || passes.some((pass) => beat > pass.from - 10 && beat < pass.to + 11)) continue;
            knolls.push({ x: riverAt(beat, m) + aside * m.river, beat, r, h: 0.7 + r * 0.14, long: 0.42 });
        }
    }
    // And a lake's: a few, with trees on them, first on one hand and then the other, so the way goes in and out among them.
    if (!sea) for (const leg of legs) {
        const own = dice(seed ^ (0x51f7 + Math.round(leg.start)));
        let hand = own() < 0.5 ? -1 : 1;
        for (let beat = Math.max(leg.start + 4, 10); leg.isles && beat < Math.min(leg.stop, end) - 4; beat += 4.5 + own() * 3) {
            const r = 6.5 + own() * 3;
            const x = wayAt(beat) + hand * (r + 7.5 + own() * 4);
            hand = -hand;
            if (lips.some((lip) => Math.abs(lip.beat - beat) < 6) || passes.some((pass) => pass.kind !== 'skim' && beat > pass.from - 5 && beat < pass.to + 5)) continue;
            knolls.push({ x, beat, r, h: 1 + r * 0.16, long: 0.6 });
        }
    }
    const walls = (x, beat) => (gorgeAt(beat) || canyonAt(beat) ? Math.max(0, height(x, beat) - height(x, beat, true)) : 0);
    return {
        /** What goes by, beat by beat (passes.js, `corridor`): nothing solid comes into it. */
        needed,
        passes, legs, all, dawn, lake: groundAt(dawn.start + 20), now, height, drawn, wood,
        /** How much of the ground's height here is a gorge's walls: from far off they aren't there yet (land.js). */
        walls,
        /** Whether anything `r` to each side would stand on them. Nobody builds or grazes there: from far off it would hang in the sky. The trees come up with them (trees.js). */
        rises: (x, beat, r) => [0, -r, r].some((dx) => walls(x + dx, beat) > 0.5),
        /** Whether something so big, put there, would stand in the stone or the trees of what you fly through; and the way in for what moves. */
        stone: (x, beat, r) => beside(passes, x, beat, wayAt(beat), r),
        through: (x, y, beat, r) => within(passes, x, y, beat, r),
        /** 1 between a gorge's walls, where nobody plows. */
        wild: (beat) => { const pass = gorgeAt(beat) ?? canyonAt(beat); return pass ? closed(pass, beat) : 0; },
        face, floorAt, lips, noise, sea,
        // For whatever looks for a place to stand: a brink's face is no such place.
        shore: (x, beat, m) => (face(x, beat) > 0.02 ? Math.min(sea ? 0.2 : 2, waterline(x, beat, m)) : waterline(x, beat, m)),
        water: (beat) => now(beat).floor - 0.6,
        /** And its level at `x`: by a ragged brink it isn't the way's own. */
        waterAt: (x, beat) => {
            if (dropping(beat)) afloat.push([x, beat]);
            return floorAt(x, beat) - 0.6;
        },
        riverAt: (beat) => {
            const mid = riverAt(beat, now(beat));
            return opening && !sea && beat < opening.until ? opening.brook(beat, mid, 1)[0] : mid;
        },
        /** The first picture's stream at `beat`: its middle, and half its width. */
        stream: (beat) => { const m = now(beat); return opening.brook(beat, riverAt(beat, m), m.river); },
        path: wayAt,
        /** The lowest a plane is drawn at `beat`: over a low stretch a voice that's lost skims the water, and never goes under it. The rules know nothing of it. */
        keel: (beat) => floorAt(wayAt(beat), beat) + 0.9,
        flight: seed,
        knoll: (k) => knolls.push(k),
        cut: (cap) => cuts.push(cap),
    };
}
