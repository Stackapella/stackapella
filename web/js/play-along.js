// Play along (docs/play-along-plan.md; Hillel's approval, 2026-12-01): for singers who play guitar, ukulele or baritone
// ukulele, chord shapes over the words as they sing. Off until chosen ("I play" in Settings, the song sheet's Play along,
// a ?play= link), and only while auth.config's playAlong (the play_along switch) is on. This module keeps the choice and
// does the sums; the strip and the diagrams are components/sing/chord-strip.js and components/chord-box.js (ai-design).
// We never listen to or score the instrument: the chords are our own data (js/play-chords.js makes them easy).

import { account } from './stores/account.js';
import { prefs } from './stores/prefs.js';
import { api } from './api.js';
import { mockWanted } from './api-mode.js';
import { count } from './usage.js';
import { simplifyChords } from './play-chords.js';

export const INSTRUMENTS = ['guitar', 'ukulele', 'baritone'];
// The song sheet's Play along (this tab only, a song id): Sing opens that song in the whole-song way, Words view.
export const PLAY_INTENT = 'stackapella.playAlongFor';

/** The switch: Play along is offered at all (auth.config playAlong, the play_along switch; staff first). */
export const playAlongOffered = () => !!account.config?.playAlong;

/** The singer's instrument while Play along is on and offered, else null. */
export function playing() {
    const instrument = prefs.play?.instrument;
    return playAlongOffered() && INSTRUMENTS.includes(instrument) ? instrument : null;
}

/** Left-handed: the diagrams mirrored (only with an instrument chosen). */
export const leftHanded = () => !!(playing() && prefs.play?.leftHanded);

/**
 * Sets "I play": an instrument (with left-handed) or null for Just singing. Kept on this device, and on the account when
 * signed in (account.update `play`, set whole). Counted as pa_on:<instrument> or pa_off when it changes.
 */
export function setPlay(instrument, { leftHanded = prefs.play?.leftHanded ?? false } = {}) {
    const before = prefs.play?.instrument ?? null;
    // since: the local day it was turned on, for pa_d7 (this device only; never sent but as that count).
    const next = INSTRUMENTS.includes(instrument) ? { instrument, leftHanded: !!leftHanded, since: before ? prefs.play.since ?? localDay() : localDay() } : null;
    prefs.play = next;
    if ((next?.instrument ?? null) !== before) count(next ? `pa_on:${next.instrument}` : 'pa_off');
    if (account.me && !mockWanted()) api.account.update({ play: next && { instrument: next.instrument, leftHanded: next.leftHanded } }).catch((error) => console.info('I play was not kept on the account', error?.code ?? error));
    return next;
}

/** Signed in: the account's I play, when this device has none (the account remembers it for every device). */
export function adoptAccountPlay(me = account.me) {
    if (!me || prefs.play || !me.play || !INSTRUMENTS.includes(me.play.instrument)) return false;
    prefs.play = { instrument: me.play.instrument, leftHanded: !!me.play.leftHanded, since: localDay() };
    return true;
}

/**
 * A ?play=ukulele (or guitar, baritone) link: Play along on for this device, said with Undo (the plan's decision 5). The
 * address keeps no ?play= after. Returns what was set, or null (no link, an unknown instrument, or the switch off).
 */
export function playFromLink(url = new URL(location.href)) {
    const asked = url.searchParams.get('play');
    if (!asked) return null;
    url.searchParams.delete('play');
    history.replaceState(history.state, '', url.pathname + (url.search ? url.search : '') + url.hash);
    if (!playAlongOffered() || !INSTRUMENTS.includes(asked)) return null;
    const before = prefs.play ? { ...prefs.play } : null;
    if (before?.instrument === asked) return before;
    const set = setPlay(asked);
    return { set, before };
}

/**
 * At app start, once auth.config is known: a ?play= link turns Play along on with "Showing ukulele chords. Change it in
 * Settings." and Undo; and signed in, the account's I play is taken where this device has none.
 */
export async function startPlayAlong({ toast, t }) {
    const got = playFromLink();
    if (got?.set) {
        const said = { guitar: t('settings.play.linkGuitar'), ukulele: t('settings.play.linkUkulele'), baritone: t('settings.play.linkBaritone') }[got.set.instrument];
        toast(said, { seconds: 10, actions: [{ label: t('settings.play.undo'), run: () => setPlay(got.before?.instrument ?? null, { leftHanded: got.before?.leftHanded ?? false }) }] });
    }
    countDaySeven();
    const { watch } = await import('vue');
    watch(() => account.me?.id ?? null, () => adoptAccountPlay(), { immediate: true });
}

const localDay = (at = Date.now()) => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** pa_d7: back on the seventh day after turning Play along on, counted once (read against pa_on seven days before). */
export function countDaySeven(at = Date.now()) {
    const since = prefs.play?.since;
    if (!playing() || !since || prefs.play.d7) return false;
    if (Math.round((Date.parse(localDay(at)) - Date.parse(since)) / 86400000) !== 7) return false;
    prefs.play = { ...prefs.play, d7: true };
    count('pa_d7');
    return true;
}

// ---- Chords for the player --------------------------------------------------------------------------------------------

/** The chords a player sees: As written (the arrangement's), or Easy (the song's checked playChords, else made). */
export function playerChords(template, easy = true) {
    if (!easy) return Array.isArray(template?.chords) ? template.chords : [];
    if (Array.isArray(template?.playChords) && template.playChords.length) return template.playChords;
    return simplifyChords(template);
}

// Open shapes a beginner plays without a barre, as pitch classes of the shape's root (the chord's name with the capo on).
// Guitar and baritone ukulele (its strings are a guitar's top four, so its shapes take a guitar's names) share them: C D
// E G A, Am Dm Em, C7 D7 E7 G7 A7 B7, with F half a barre. A soprano or tenor ukulele (GCEA) has its own: C D F G A,
// Am Dm Em Gm, C7 D7 E7 G7 A7, with Bb and B7 half a barre.
const OPEN = {
    guitar: { maj: [0, 2, 4, 7, 9], min: [2, 4, 9], dom7: [0, 2, 4, 7, 9, 11], dim: [] },
    ukulele: { maj: [0, 2, 5, 7, 9], min: [2, 4, 7, 9], dom7: [0, 2, 4, 7, 9], dim: [] },
};
const HALF = { guitar: { maj: [5], min: [], dom7: [], dim: [] }, ukulele: { maj: [10], min: [], dom7: [11], dim: [] } };
const CAPO_SUGGEST_MAX = 5; // the highest capo suggested (the stepper still goes to theory.js CAPO_MAX)
const shapesOf = (instrument) => (instrument === 'ukulele' ? 'ukulele' : 'guitar');
const pc = (n) => ((n % 12) + 12) % 12;

/** How hard one chord's shape is: 0 open, 1 half a barre, 2 a barre. */
export function shapeCost(root, quality, instrument = 'guitar') {
    const kind = shapesOf(instrument);
    const q = quality === 'dom7' ? 'dom7' : quality === 'min' ? 'min' : quality === 'dim' ? 'dim' : 'maj';
    if (OPEN[kind][q].includes(pc(root))) return 0;
    if (HALF[kind][q].includes(pc(root))) return 1;
    return 2;
}

/**
 * The capo for a beginner (coordinator, 2026-12-01), in the key the singer sings (`transpose`: project.transpose,
 * semitones): the lowest capo from 0 to CAPO_SUGGEST_MAX (5) whose shapes are all open, with no barre; when none is,
 * the one with the fewest barres, the lower capo on a tie. A barre is any distinct chord whose shape isn't open: a full
 * barre and a half one (F's) count as one each. So C F G Dm goes to capo 5 (G C D Am), and a song open at capo 0 stays there. A ukulele defaults
 * to no capo, so it gets 0 unless asked (`ukuleleCapo`); a baritone takes a guitar's shapes.
 * Returns `{ capo, barres, cost, shapes }` (`cost`: shapeCost summed, half a barre 1, a barre 2; `shapes`: the chords
 * as played, roots moved down by the capo).
 */
export function suggestCapo(chords, { transpose = 0, instrument = 'guitar', ukuleleCapo = false, maxFret = CAPO_SUGGEST_MAX } = {}) {
    const distinct = [...new Map((chords ?? []).map((c) => [`${pc(c.root + transpose)}:${c.quality}`, { root: pc(c.root + transpose), quality: c.quality }])).values()];
    const top = instrument === 'ukulele' && !ukuleleCapo ? 0 : Math.min(maxFret, CAPO_SUGGEST_MAX);
    let best = null;
    for (let capo = 0; capo <= top; capo++) {
        const costs = distinct.map((c) => shapeCost(c.root - capo, c.quality, instrument));
        const here = { capo, barres: costs.filter((x) => x > 0).length, cost: costs.reduce((a, b) => a + b, 0) };
        if (here.barres === 0) {
            best = here; // allOpen: the lowest all-open capo wins outright
            break;
        }
        if (!best || here.barres < best.barres) best = here;
    }
    best ??= { capo: 0, barres: 0, cost: 0 };
    return { capo: best.capo, barres: best.barres, cost: best.cost, shapes: distinct.map((c) => ({ root: pc(c.root - best.capo), quality: c.quality })) };
}

/**
 * Easy key, only when asked: of the key moves that fit the singer (`allowed`: transposes in semitones, the song's own 0
 * among them when it fits), the one whose chords are easiest with no capo; the nearest move on a tie. Null with none.
 */
export function easyKey(chords, { allowed = [0], instrument = 'guitar' } = {}) {
    let best = null;
    for (const shift of allowed) {
        const { cost } = suggestCapo(chords, { transpose: shift, instrument, maxFret: 0 });
        if (!best || cost < best.cost || (cost === best.cost && Math.abs(shift) < Math.abs(best.shift))) best = { shift, cost };
    }
    return best;
}
